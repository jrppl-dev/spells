<?php

declare(strict_types=1);

namespace Spells\CodeReview3d;

// Tells PHPStan where the project's classes are, from Composer's own lists.
// Nothing in vendor/ is included, because it would run code of the project and its libraries.

foreach (['CallCollector', 'StructureCollector', 'WriteMapRule'] as $class) {
    require_once __DIR__ . '/' . $class . '.php';
}

/** Lets PHPStan look up which file holds a class, and never includes that file. */
final class FileFinder extends \Composer\Autoload\ClassLoader
{
    public function loadClass($class): ?bool
    {
        return null;
    }
}

$places = json_decode(file_get_contents(getenv('CODE_REVIEW_3D_CLASS_PLACES')), true, 512, JSON_THROW_ON_ERROR);
$finder = new FileFinder();
foreach ($places['namespaces'] as $prefix => $paths) {
    $finder->set($prefix, $paths);
}
foreach ($places['psr4'] as $prefix => $paths) {
    $finder->setPsr4($prefix, $paths);
}
$finder->addClassMap(array_map(current(...), array_filter($places['classmap'])));
$finder->register();
