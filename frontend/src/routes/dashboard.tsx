import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { auth, database, redis } from "~/lib/api";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";

export const Route = createFileRoute("/dashboard" as any)({
  component: DashboardPage,
});

function DashboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [testResult, setTestResult] = useState<string | null>(null);

  // Check auth
  const { data: user, isLoading: isLoadingUser } = useQuery({
    queryKey: ["me"],
    queryFn: auth.me,
    retry: false,
  });

  // Get database info
  const { data: dbInfo, isLoading: isLoadingDb } = useQuery({
    queryKey: ["database-info"],
    queryFn: database.info,
    enabled: !!user,
  });

  const logoutMutation = useMutation({
    mutationFn: auth.logout,
    onSuccess: () => {
      queryClient.clear();
      navigate({ to: "/" });
    },
  });

  const testSetMutation = useMutation({
    mutationFn: () => redis.set("test-key", `Hello from OpenStash at ${new Date().toISOString()}`),
    onSuccess: () => {
      setTestResult("Key set successfully!");
    },
    onError: (err: Error) => {
      setTestResult(`Error: ${err.message}`);
    },
  });

  const testGetMutation = useMutation({
    mutationFn: () => redis.get("test-key"),
    onSuccess: (data) => {
      setTestResult(data.value ? `Value: ${data.value}` : "Key not found");
    },
    onError: (err: Error) => {
      setTestResult(`Error: ${err.message}`);
    },
  });

  // Redirect if not logged in
  if (!isLoadingUser && !user) {
    navigate({ to: "/" });
    return null;
  }

  if (isLoadingUser || isLoadingDb) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-gray-600">Loading...</p>
      </div>
    );
  }

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto max-w-4xl px-4 py-4 flex items-center justify-between">
          <h1 className="text-xl font-bold text-gray-900">OpenStash</h1>
          <Button variant="ghost" onClick={() => logoutMutation.mutate()}>
            Logout
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 space-y-6">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-gray-900">
            Welcome, {user?.email}!
          </h2>
          <p className="mt-1 text-gray-600">
            Your Redis database is ready to use
          </p>
        </div>

        {dbInfo && (
          <>
            <Card>
              <CardHeader>
                <CardTitle>Your Redis Database</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <p className="text-sm font-medium text-gray-500">Name</p>
                  <p className="text-gray-900">{dbInfo.name}</p>
                </div>

                <div>
                  <p className="text-sm font-medium text-gray-500">
                    Redis Connection String
                  </p>
                  <div className="flex items-center gap-2 mt-1">
                    <code className="flex-1 rounded bg-gray-100 px-3 py-2 text-sm font-mono break-all">
                      {dbInfo.connectionString}
                    </code>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => copyToClipboard(dbInfo.connectionString)}
                    >
                      Copy
                    </Button>
                  </div>
                </div>

                <div>
                  <p className="text-sm font-medium text-gray-500">
                    HTTP API Endpoint
                  </p>
                  <div className="flex items-center gap-2 mt-1">
                    <code className="flex-1 rounded bg-gray-100 px-3 py-2 text-sm font-mono">
                      {dbInfo.httpEndpoint}
                    </code>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => copyToClipboard(dbInfo.httpEndpoint)}
                    >
                      Copy
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="font-medium text-gray-500">Host</p>
                    <p className="text-gray-900">{dbInfo.redisHost}</p>
                  </div>
                  <div>
                    <p className="font-medium text-gray-500">Port</p>
                    <p className="text-gray-900">{dbInfo.redisPort}</p>
                  </div>
                  <div>
                    <p className="font-medium text-gray-500">DB Index</p>
                    <p className="text-gray-900">{dbInfo.redisDbIndex}</p>
                  </div>
                  <div>
                    <p className="font-medium text-gray-500">Password</p>
                    <p className="text-gray-900 font-mono">{dbInfo.redisPassword}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Quick Test</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex gap-2">
                  <Button
                    onClick={() => testSetMutation.mutate()}
                    disabled={testSetMutation.isPending}
                  >
                    {testSetMutation.isPending ? "Setting..." : "Set Test Key"}
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => testGetMutation.mutate()}
                    disabled={testGetMutation.isPending}
                  >
                    {testGetMutation.isPending ? "Getting..." : "Get Test Key"}
                  </Button>
                </div>
                {testResult && (
                  <div className="rounded bg-gray-100 px-3 py-2 text-sm font-mono">
                    {testResult}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Code Example (Node.js)</CardTitle>
              </CardHeader>
              <CardContent>
                <pre className="rounded bg-gray-900 text-gray-100 p-4 text-sm overflow-x-auto">
{`import Redis from 'ioredis';

const redis = new Redis({
  host: '${dbInfo.redisHost}',
  port: ${dbInfo.redisPort},
  password: '${dbInfo.redisPassword}',
  db: ${dbInfo.redisDbIndex}
});

// Set a key
await redis.set('hello', 'world');

// Get a key
const value = await redis.get('hello');
console.log(value); // "world"`}
                </pre>
              </CardContent>
            </Card>
          </>
        )}
      </main>
    </div>
  );
}
