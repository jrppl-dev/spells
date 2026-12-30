<?php

namespace App\Tests\Lab;

use Doctrine\DBAL\Connection;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

abstract class LabTestCase extends WebTestCase
{
    protected KernelBrowser $client;
    protected Connection $database;
    protected int $alice;
    protected int $bob;
    protected int $list;

    protected function setUp(): void
    {
        $this->client = static::createClient();
        $this->database = static::getContainer()->get('doctrine.dbal.default_connection');
        foreach (['activity_log', 'task', 'todo_list', 'app_user'] as $table) {
            $this->database->executeStatement('DELETE FROM '.$table);
        }
        $this->alice = $this->insert('app_user', ['name' => 'Alice', 'email' => 'alice@example.com']);
        $this->bob = $this->insert('app_user', ['name' => 'Bob', 'email' => 'bob@example.com']);
        $this->list = $this->insert('todo_list', ['name' => 'Groceries', 'owner_id' => $this->alice, 'created_at' => '2026-01-01 00:00:00']);
    }

    protected function insert(string $table, array $values): int
    {
        $this->database->insert($table, $values);

        return (int) $this->database->lastInsertId();
    }

    protected function insertTask(array $values = []): int
    {
        return $this->insert('task', $values + [
            'title' => 'Milk',
            'status' => 'todo',
            'priority' => 2,
            'list_id' => $this->list,
            'created_at' => '2026-01-01 00:00:00',
        ]);
    }

    protected function savedTask(int $id): array
    {
        return $this->database->fetchAssociative('SELECT * FROM task WHERE id = ?', [$id]);
    }

    protected function savedDueDate(int $id): ?string
    {
        $dueDate = $this->savedTask($id)['due_date'];

        return null === $dueDate ? null : substr($dueDate, 0, 10);
    }

    protected function logIn(int $user): void
    {
        $this->client->request('GET', '/switch-user/'.$user);
    }

    protected function callApi(string $method, string $uri, ?int $user, ?array $body = null): array
    {
        $headers = ['CONTENT_TYPE' => 'application/json'];
        if (null !== $user) {
            $headers['HTTP_X_USER_ID'] = (string) $user;
        }
        $this->client->request($method, $uri, [], [], $headers, null === $body ? null : json_encode($body));

        return json_decode($this->client->getResponse()->getContent(), true) ?? [];
    }
}
