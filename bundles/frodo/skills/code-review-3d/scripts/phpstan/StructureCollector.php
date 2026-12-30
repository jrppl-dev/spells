<?php

declare(strict_types=1);

namespace Spells\CodeReview3d;

use PhpParser\Node;
use PhpParser\Node\Stmt;
use PhpParser\NodeFinder;
use PhpParser\PrettyPrinter\Standard;
use PHPStan\Analyser\Scope;
use PHPStan\Collectors\Collector;
use PHPStan\Reflection\ReflectionProvider;
use PHPStan\Node\FileNode;

/**
 * The classes, methods and functions of one file, with their lines, and the classes named by properties and attributes.
 *
 * @implements Collector<FileNode, list<array<string, mixed>>>
 */
final class StructureCollector implements Collector
{
    public function __construct(private ReflectionProvider $reflectionProvider)
    {
    }

    public function getNodeType(): string
    {
        return FileNode::class;
    }

    public function processNode(Node $node, Scope $scope): array
    {
        $finder = new NodeFinder();
        $structures = [];
        foreach ($finder->findInstanceOf($node->getNodes(), Stmt\ClassLike::class) as $class) {
            if ($class->name !== null && !str_starts_with($class->name->toString(), 'AnonymousClass')) {
                $structures[] = $this->describeClass($class, $finder);
            }
        }
        foreach ($finder->findInstanceOf($node->getNodes(), Stmt\Function_::class) as $function) {
            $structures[] = ['kind' => 'function', 'attributes' => []] + $this->describeFunction($function, $function->namespacedName->toString());
        }

        return $structures;
    }

    /** @return array<string, mixed> */
    private function describeClass(Stmt\ClassLike $class, NodeFinder $finder): array
    {
        $parents = match (true) {
            $class instanceof Stmt\Class_ => array_filter([$class->extends, ...$class->implements]),
            $class instanceof Stmt\Interface_ => $class->extends,
            $class instanceof Stmt\Enum_ => $class->implements,
            default => [],
        };
        $parts = [...$parents, ...$class->attrGroups];
        foreach ($class->stmts as $statement) {
            if ($statement instanceof Stmt\Property || $statement instanceof Stmt\TraitUse) {
                $parts[] = $statement;
            }
        }

        return [
            'kind' => 'class',
            'trait' => $class instanceof Stmt\Trait_,
            'name' => $class->namespacedName->toString(),
            'first' => $class->getDocComment()?->getStartLine() ?? $class->getStartLine(),
            'last' => $class->getEndLine(),
            'parents' => array_map(static fn (Node\Name $name): string => $name->toString(), array_values($parents)),
            'uses' => $this->findNamedClasses($parts, $finder),
            'attributes' => $this->describeAttributes($class->attrGroups),
            'methods' => array_map(
                fn (Stmt\ClassMethod $method): array => [
                    'abstract' => $method->stmts === null,
                    'public' => $method->isPublic(),
                    'attributes' => $this->describeAttributes($method->attrGroups),
                ] + $this->describeFunction($method, $method->name->toString()),
                $class->getMethods(),
            ),
        ];
    }

    /** @return array<string, mixed> */
    private function describeFunction(Stmt\ClassMethod|Stmt\Function_ $function, string $name): array
    {
        $printer = new Standard();

        return [
            'name' => $name,
            'comment' => $function->getDocComment()?->getStartLine() ?? $function->getStartLine(),
            'first' => $function->getStartLine(),
            'last' => $function->getEndLine(),
            'params' => array_map(function (Node\Param $param) use ($printer): string {
                $plain = clone $param;
                $plain->attrGroups = [];
                $plain->hooks = [];
                $plain->flags = 0;
                $this->useShortNames($plain);
                $plain->setAttribute('comments', []);

                return $printer->prettyPrint([$plain]);
            }, $function->params),
            'returns' => $function->returnType === null ? '' : $this->shortenNames($printer->prettyPrint([$function->returnType])),
        ];
    }

    private function useShortNames(Node\Param $param): void
    {
        if ($param->type instanceof Node\Name) {
            $param->type = new Node\Name($param->type->getLast());
        }
    }

    private function shortenNames(string $type): string
    {
        return preg_replace('/\\\\?(?:\w+\\\\)+(\w+)/', '$1', $type);
    }

    /**
     * @param array<Node> $parts
     * @return list<array{name: string, file: ?string, start: int, end: int}>
     */
    private function findNamedClasses(array $parts, NodeFinder $finder): array
    {
        $attributeNames = array_map(static fn (Node\Attribute $attribute): Node => $attribute->name, $finder->findInstanceOf($parts, Node\Attribute::class));
        $named = [];
        foreach ($finder->findInstanceOf($parts, Node\Name::class) as $name) {
            if (!in_array($name, $attributeNames, true) && !$name->isSpecialClassName()) {
                $known = $this->reflectionProvider->hasClass($name->toString()) ? $this->reflectionProvider->getClass($name->toString()) : null;
                $named[] = [
                    'name' => $known?->getName() ?? $name->toString(),
                    'file' => $known?->getFileName(),
                    'start' => $name->getStartFilePos(),
                    'end' => $name->getEndFilePos() + 1,
                ];
            }
        }

        return $named;
    }

    /**
     * @param array<Node\AttributeGroup> $groups
     * @return list<string>
     */
    private function describeAttributes(array $groups): array
    {
        $printer = new Standard();
        $described = [];
        foreach ($groups as $group) {
            foreach ($group->attrs as $attribute) {
                $described[] = $this->shortenNames($printer->prettyPrint([$attribute]));
            }
        }

        return $described;
    }
}
