<?php

declare(strict_types=1);

namespace Spells\CodeReview3d;

use PhpParser\Node;
use PHPStan\Analyser\Scope;
use PHPStan\Node\CollectedDataNode;
use PHPStan\Rules\Rule;

/**
 * Not a check: it runs once at the end and saves what the collectors found.
 *
 * @implements Rule<CollectedDataNode>
 */
final class WriteMapRule implements Rule
{
    public function getNodeType(): string
    {
        return CollectedDataNode::class;
    }

    public function processNode(Node $node, Scope $scope): array
    {
        file_put_contents(getenv('CODE_REVIEW_3D_OUTPUT'), json_encode([
            'calls' => array_merge(...array_values($node->get(CallCollector::class))),
            'structures' => array_map(static fn (array $found): array => $found[0], $node->get(StructureCollector::class)),
        ], JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE));

        return [];
    }
}
