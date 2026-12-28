<?php

declare(strict_types=1);

namespace Spells\CodeReview3d;

use PhpParser\Node;
use PhpParser\Node\Expr;
use PHPStan\Analyser\Scope;
use PHPStan\Collectors\Collector;
use PHPStan\Node\FunctionCallableNode;
use PHPStan\Node\MethodCallableNode;
use PHPStan\Node\StaticMethodCallableNode;
use PHPStan\Reflection\ClassReflection;
use PHPStan\Reflection\ParametersAcceptor;
use PHPStan\Reflection\ReflectionProvider;
use PHPStan\Type\TypeCombinator;
use PHPStan\Type\VerbosityLevel;

/**
 * Every call and `new`: where its name is written, its arguments, and the methods it can reach.
 *
 * @implements Collector<Node, array<string, mixed>>
 */
final class CallCollector implements Collector
{
    public function __construct(private ReflectionProvider $reflectionProvider)
    {
    }

    public function getNodeType(): string
    {
        return Node::class;
    }

    public function processNode(Node $node, Scope $scope): ?array
    {
        if ($node instanceof MethodCallableNode || $node instanceof StaticMethodCallableNode || $node instanceof FunctionCallableNode) {
            $node = $node->getOriginalNode();
        }
        if (!$node instanceof Expr\CallLike) {
            return null;
        }

        $name = match (true) {
            $node instanceof Expr\New_ => $node->class,
            $node instanceof Expr\MethodCall, $node instanceof Expr\NullsafeMethodCall, $node instanceof Expr\StaticCall, $node instanceof Expr\FuncCall => $node->name,
            default => null,
        };
        if (!$name instanceof Node || $name instanceof Node\Stmt\Class_) {
            return null;
        }

        try {
            $targets = $this->findTargets($node, $scope);
        } catch (\Throwable) {
            // one failure here would make PHPStan drop the whole run, so this call is shown as unclear
            $targets = [];
        }
        if ($targets === null) {
            return null;
        }

        return [
            'file' => $scope->isInTrait() ? $scope->getTraitReflection()->getFileName() : $scope->getFile(),
            'start' => $name->getStartFilePos(),
            'end' => $name->getEndFilePos() + 1,
            'args' => array_map(
                static fn (Node $argument): array => [$argument->getStartFilePos(), $argument->getEndFilePos() + 1],
                $node->isFirstClassCallable() ? [] : $node->getArgs(),
            ),
            'targets' => $targets,
        ];
    }

    /** @return list<array<string, mixed>>|null null for a call that never leads to project or library code */
    private function findTargets(Expr\CallLike $node, Scope $scope): ?array
    {
        if ($node instanceof Expr\FuncCall && $node->name instanceof Node\Name) {
            return $this->findFunction($node->name, $scope);
        }
        if ($node instanceof Expr\FuncCall) {
            if ($scope->getType($node->name) instanceof \PHPStan\Type\ClosureType) {
                return null;
            }

            return $this->findMethods($scope->getType($node->name), '__invoke', $scope);
        }
        if ($node instanceof Expr\New_) {
            return $node->class instanceof Node\Name
                ? $this->findMethods($scope->resolveTypeByName($node->class), '__construct', $scope)
                : [];
        }
        if (!$node->name instanceof Node\Identifier) {
            return [];
        }
        $type = match (true) {
            $node instanceof Expr\StaticCall && $node->class instanceof Node\Name => $scope->resolveTypeByName($node->class),
            $node instanceof Expr\StaticCall => $scope->getType($node->class),
            default => $scope->getType($node->var),
        };

        return $this->findMethods($type, $node->name->toString(), $scope);
    }

    /** @return list<array<string, mixed>>|null */
    private function findFunction(Node\Name $name, Scope $scope): ?array
    {
        if (!$this->reflectionProvider->hasFunction($name, $scope)) {
            return [];
        }
        $function = $this->reflectionProvider->getFunction($name, $scope);
        if ($function->isBuiltin() || $function->getFileName() === null) {
            return null;
        }

        return [['class' => '', 'method' => $function->getName(), 'file' => $function->getFileName(), 'abstract' => false]
            + $this->describeSignature($function->getVariants()[0])];
    }

    /** @return list<array<string, mixed>> */
    private function findMethods(\PHPStan\Type\Type $type, string $method, Scope $scope): array
    {
        $targets = [];
        foreach (TypeCombinator::removeNull($type)->getObjectClassReflections() as $class) {
            if (!$class->hasMethod($method)) {
                if ($method === '__construct') {
                    $targets[] = ['class' => $class->getName(), 'method' => '', 'file' => $class->getFileName(), 'abstract' => false, 'params' => [], 'returns' => ''];
                }
                continue;
            }
            $reflection = $class->getMethod($method, $scope);
            $owner = $reflection->getDeclaringClass();
            $targets[] = [
                'class' => $owner->getName(),
                'method' => $reflection->getName(),
                'file' => $this->findFile($owner, $reflection->getName()),
                'abstract' => $owner->isInterface() || ($owner->hasNativeMethod($reflection->getName())
                    && $owner->getNativeReflection()->getMethod($reflection->getName())->isAbstract()),
            ] + $this->describeSignature($reflection->getVariants()[0]);
        }

        return $targets;
    }

    /** The file that holds the body, which is the trait's when the method comes from one. */
    private function findFile(ClassReflection $class, string $method): ?string
    {
        $file = $class->hasNativeMethod($method) ? $class->getNativeReflection()->getMethod($method)->getFileName() : null;

        return $file ?: $class->getFileName();
    }

    /** @return array{params: list<string>, returns: string} */
    private function describeSignature(ParametersAcceptor $signature): array
    {
        $params = [];
        foreach ($signature->getParameters() as $parameter) {
            $params[] = $parameter->getType()->describe(VerbosityLevel::typeOnly())
                . ($parameter->isVariadic() ? ' ...$' : ' $') . $parameter->getName()
                . ($parameter->isOptional() && !$parameter->isVariadic() ? ' = default' : '');
        }

        return ['params' => $params, 'returns' => $signature->getReturnType()->describe(VerbosityLevel::typeOnly())];
    }
}
