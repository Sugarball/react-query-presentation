import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useMutation,
  useQueryClient,
  useInfiniteQuery,
} from "@tanstack/react-query";
import {
  Deck,
  Slide,
  Text,
  CodePane,
  FlexBox,
  Heading,
  Appear,
  Box,
} from "spectacle";
import { LiveProvider, LiveEditor, LiveError, LivePreview } from "react-live";
import { defaultTheme } from "spectacle";
import "./styles.css";

// Create a QueryClient instance
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

// Real API function for demo
const fetchTodos = async () => {
  const response = await fetch("http://localhost:3011/api/todos");
  if (!response.ok) {
    throw new Error("Failed to fetch todos");
  }
  return response.json();
};

// Custom LiveEditor with reset functionality
const LiveEditorWithReset = ({ originalCode, ...props }) => {
  const [code, setCode] = useState(originalCode);
  const [key, setKey] = useState(0);

  const handleReset = () => {
    // setCode(originalCode);
    setKey((prev) => prev + 1);
  };

  return (
    <div>
      <LiveEditor key={key} style={{ maxHeight: "400px", overflow: "auto" }} />
    </div>
  );
};

// Scope for live code examples
const scope = {
  React,
  useQuery,
  useMutation,
  useQueryClient,
  useInfiniteQuery,
  fetchTodos,
};

// Live code examples
const basicQueryExample = `
function TodoList() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['todos'],
    queryFn: fetchTodos,
  });

  if (isLoading) return <div>Loading...</div>;
  if (error) return <div>Error: {error.message}</div>;

  return (
  <>
    <ul>
      {data?.todos?.map(todo => (
        <li key={todo.id} style={{ 
          textDecoration: todo.completed ? 'line-through' : 'none',
          color: todo.completed ? '#888' : '#000'
        }}>
          {todo.title}
        </li>
      ))}
    </ul>
    <button>Refetch</button>
    </>
  );
}

`;

const mutationExample = `
function AddTodo() {
  const [title, setTitle] = React.useState('');
  const queryClient = useQueryClient();
  
  const addTodoMutation = useMutation({
    mutationFn: (newTodo) => 
      fetch('http://localhost:3011/api/todos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newTodo),
      }).then(res => res.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['todos'] });
      setTitle('');
    },
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (title.trim()) {
      addTodoMutation.mutate({ title: title.trim(), completed: false });
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Add new todo..."
        style={{ padding: '8px', marginRight: '8px' }}
      />
      <button type="submit" disabled={addTodoMutation.isPending}>
        {addTodoMutation.isPending ? 'Adding...' : 'Add Todo'}
      </button>
    </form>
  );
}

`;

const infiniteQueryExample = `
function InfiniteTodoList() {
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
  } = useInfiniteQuery({
    queryKey: ['todos', 'infinite'],
    queryFn: ({ pageParam = 0 }) => 
      fetch(\`http://localhost:3011/api/todos?page=\${pageParam}&limit=1\`).then(res => res.json()),
    getNextPageParam: (lastPage, pages) => 
      lastPage.hasMore ? pages.length : undefined,
  });

  if (isLoading) return <div>Loading...</div>;

  return (
    <div>
      {data?.pages.map((page, i) => (
        <div key={i} style={{padding: 12}}>
          {page.todos.map(todo => (
            <div key={todo.id}>{todo.title}</div>
          ))}
        </div>
      ))}
      <button
        onClick={() => fetchNextPage()}
        disabled={!hasNextPage || isFetchingNextPage}
      >
        {isFetchingNextPage
          ? 'Loading more...'
          : hasNextPage
          ? 'Load More'
          : 'Nothing more to load'}
      </button>
    </div>
  );
}

`;

const optimisticUpdateExample = `function OptimisticTodoList() {
  const queryClient = useQueryClient();
  const { data: { todos } = {} } = useQuery({
    queryKey: ['todos'],
    queryFn: fetchTodos
  });

  const toggleMutation = useMutation({
    mutationFn: (todoId) => {
      const todo = todos.find(t => t.id === todoId);
      return fetch(\`http://localhost:3011/api/todos/\${todoId}\`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ completed: !todo.completed }),
      }).then(res => res.json());
    },
    onMutate: async (todoId) => {
      // Cancel outgoing refetches
      await queryClient.cancelQueries({ queryKey: ['todos'] });
      
      // Snapshot the previous value
      const previousTodos = queryClient.getQueryData(['todos']);
      
      // Optimistically update to the new value
      queryClient.setQueryData(['todos'], old => ({
        ...old,
        todos: old.todos.map(todo => 
          todo.id === todoId 
            ? {...todo, completed: !todo.completed}
            : todo
        )
      }));

      // Return context with the snapshotted value
      return { previousTodos };
    },
    onError: (err, variables, context) => {
      // Rollback on error
      if (context?.previousTodos) {
        queryClient.setQueryData(['todos'], context.previousTodos);
      }
    },
    onSettled: () => {
      // Always refetch after error or success
      queryClient.invalidateQueries({ queryKey: ['todos'] });
    }
  });

  if (!todos?.length) return <div>Loading...</div>;

  return (
    <ul>
      {todos.map(todo => (
        <li 
          key={todo.id}
          onClick={() => toggleMutation.mutate(todo.id)}
          style={{
            textDecoration: todo.completed ? 'line-through' : 'none',
            cursor: 'pointer',
            padding: '8px',
            margin: '4px 0',
          }}
        >
          {todo.title}
        </li>
      ))}
    </ul>
  );
}`;

const cachingExample = `function CachingExample() {
  const [cacheConfig, setCacheConfig] = React.useState('default');
  const [lastFetchTime, setLastFetchTime] = React.useState(null);

  // Different cache configurations
  const getCacheConfig = () => {
    switch (cacheConfig) {
    case 'conservative':
      return { staleTime: 30 * 1000, gcTime: 5 * 60 * 1000 }; // 30s stale, 5min cache
      case 'real-time':
        return { staleTime: 0, gcTime: 2 * 60 * 1000 }; // Always stale, 2min cache
      default:
        return { staleTime: 5 * 60 * 1000, gcTime: 10 * 60 * 1000 }; // 5min stale, 10min cache
    }
  };

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['todos', cacheConfig],
    queryFn: async () => {
      setLastFetchTime(new Date().toLocaleTimeString());
      const response = await fetch('http://localhost:3011/api/todos');
      if (!response.ok) throw new Error('Failed to fetch');
      return response.json();
    },
    ...getCacheConfig(),
  });

  const todos = data?.todos || [];

  const getCacheStatus = () => {
    if (isLoading) return '🔄 Loading...';
    if (isFetching) return '🔄 Refetching in background';
    return '✅ Cached data (no network request)';
  };

  return (
    <div>
      <div style={{ marginBottom: '16px' }}>
        <label style={{ marginRight: '8px' }}>Cache Strategy:</label>
        <select 
          value={cacheConfig} 
          onChange={(e) => setCacheConfig(e.target.value)}
          style={{ padding: '4px 8px', marginRight: '8px' }}
        >
          <option value="default">Default (5min stale)</option>
          <option value="conservative">Conservative (30s stale)</option>
          <option value="real-time">Real-time (always stale)</option>
        </select>
        <button 
          onClick={() => refetch()}
          style={{
            padding: '4px 8px',
            backgroundColor: '#007acc',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer'
          }}
        >
          🔄 Force Refetch
        </button>
      </div>

      <div style={{ marginBottom: '16px', padding: '8px', borderRadius: '4px' }} className="border">
        <strong>Status:</strong> {getCacheStatus()}<br/>
        <strong>Last Fetch:</strong> {lastFetchTime || 'Never'}<br/>
        <strong>Stale Time:</strong> {getCacheConfig().staleTime / 1000}s<br/>
        <strong>Cache Time:</strong> {getCacheConfig().gcTime / 1000}s
      </div>

      <div>
        <h4>Todo List ({todos.length} items)</h4>
        <ul style={{ maxHeight: '200px', overflow: 'auto' }}>
          {todos.map(todo => (
            <li key={todo.id} style={{
              textDecoration: todo.completed ? 'line-through' : 'none',
              color: todo.completed ? '#888' : 'white',
              padding: '4px 0'
            }}>
              {todo.title}
            </li>
          ))}
        </ul>
      </div>

      <div style={{ marginTop: '16px', fontSize: '12px', }}>
        <p><strong>Try:</strong></p>
        <ul>
          <li>Switch cache strategies and watch the status</li>
          <li>Click "Force Refetch" to bypass cache</li>
          <li>Wait for stale time to see background refetch</li>
        </ul>
      </div>
    </div>
  );
}`;

const prefetchingExample = `function PrefetchingExample() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = React.useState('other');


  // Prefetch on hover
  const handleTabHover = (tabName) => {
    if (tabName === 'todos') {
      queryClient.prefetchQuery({
        queryKey: ['todos'],
        queryFn: fetchTodos,
      });
    }
  };

  const { data: todosData } = useQuery({
    queryKey: ['todos'],
    queryFn: fetchTodos,
    enabled: activeTab === 'todos',
  });

  const todos = todosData?.todos || [];

  return (
    <div>
      <div style={{ marginBottom: '16px' }}>
        <button
          onClick={() => setActiveTab('todos')}
          onMouseEnter={() => handleTabHover('todos')}
          style={{
            padding: '8px 16px',
            marginRight: '8px',
            backgroundColor: activeTab === 'todos' ? '#007acc' : '#f0f0f0',
            color: activeTab === 'todos' ? 'white' : '#333',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer'
          }}
        >
          Todos
        </button>
        <button
          onClick={() => setActiveTab('other')}
          style={{
            padding: '8px 16px',
            backgroundColor: activeTab === 'other' ? '#007acc' : '#f0f0f0',
            color: activeTab === 'other' ? 'white' : '#333',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer'
          }}
        >
          Other Tab
        </button>
      </div>

      {activeTab === 'todos' && (
        <div>
          <h4>Todo List (Prefetched)</h4>
          <ul>
            {todos.map(todo => (
              <li key={todo.id} style={{
                textDecoration: todo.completed ? 'line-through' : 'none',
                color: todo.completed ? '#888' : '#eee',
                padding: '12px'
              }}>
                {todo.title}
              </li>
            ))}
          </ul>
          
        </div>
      )}

      {activeTab === 'other' && (
        <div>
          <h4>Other Content</h4>
          <p>Switch back to Todos tab - data should load instantly!</p>
        </div>
      )}
    </div>
  );
}`;

function Presentation() {
  return (
    <QueryClientProvider client={queryClient}>
      <Deck theme={defaultTheme}>
        {/* Title Slide */}
        <Slide>
          <FlexBox
            height="100%"
            flexDirection="column"
            justifyContent="center"
            alignItems="center"
            border="1px solid rgb(252, 105, 134);"
          >
            <Heading fontSize="h1" color="primary">
              React Query
            </Heading>
            <Text fontSize="h3" color="secondary" margin="0">
              Powerful data synchronization for React
            </Text>
            <Appear>
              <Text fontSize="h4" color="tertiary" margin="20px 0 0 0">
                TanStack Query v5
              </Text>
            </Appear>
          </FlexBox>
        </Slide>
        {/* The Problem */}
        <Slide>
          <FlexBox
            height="100%"
            flexDirection="column"
            justifyContent="center"
            alignItems="center"
            border="1px solid rgb(252, 105, 134);"
          >
            <Heading fontSize="h2" color="primary">
              The Problem
            </Heading>
            <Box margin="20px 0">
              <Text fontSize="h4" color="primary">
                Most core web frameworks lack opinionated data management
                solutions,This leads to:
              </Text>
            </Box>
            <Box>
              <Text fontSize="h4" color="secondary" className="border">
                🏗️ Building meta-frameworks with strict data-fetching opinions
              </Text>
              <Text fontSize="h4" color="secondary" className="border">
                🛠️ Inventing custom data-fetching solutions
              </Text>
              <Text fontSize="h4" color="secondary" className="border">
                🔧 Cobbling together component state and side-effects
              </Text>
              <Text fontSize="h4" color="secondary" className="border">
                🗄️ Using general-purpose state management for async data
              </Text>
            </Box>
          </FlexBox>
        </Slide>

        <Slide>
          <FlexBox
            height="100%"
            flexDirection="column"
            justifyContent="center"
            alignItems="center"
            className="border"
          >
            <Heading fontSize="h2" color="primary">
              What is React Query?
            </Heading>
            <Box margin="20px 0">
              <Text fontSize="h4" color="secondary">
                React Query is a powerful library for managing, caching, and
                synchronizing server state in React applications.
              </Text>
            </Box>
            <Box margin="20px 0" width="100%">
              <FlexBox
                height="100%"
                justifyContent="center"
                alignItems="center"
              >
                <Box width="45%">
                  <Text fontSize="h4" color="secondary" className="border">
                    🗄️ Caching... (possibly the hardest thing to do in
                    programming)
                  </Text>
                  <Text fontSize="h4" color="secondary" className="border">
                    🔄 Deduping multiple requests for the same data into a
                    single request
                  </Text>
                  <Text fontSize="h4" color="secondary" className="border">
                    ⚡️ Updating "out of date" data in the background
                  </Text>
                  <Text fontSize="h4" color="secondary" className="border">
                    🔍 Knowing when data is "out of date"
                  </Text>
                </Box>
                <Box width="45%">
                  <Text fontSize="h4" color="secondary" className="border">
                    ⚡️ Reflecting updates to data as quickly as possible
                  </Text>
                  <Text fontSize="h4" color="secondary" className="border">
                    📊 Performance optimizations like pagination and lazy
                    loading data
                  </Text>
                  <Text fontSize="h4" color="secondary" className="border">
                    🧹 Managing memory and garbage collection of server state
                  </Text>
                  <Text fontSize="h4" color="secondary" className="border">
                    🔄 Memoizing query results with structural sharing
                  </Text>
                </Box>
              </FlexBox>
            </Box>
          </FlexBox>
        </Slide>

        {/* Basic Query Example */}
        <Slide>
          <Heading fontSize="h2" color="primary">
            Basic Query Example
          </Heading>
          <LiveProvider code={basicQueryExample} scope={scope} noInline={false}>
            <FlexBox
              height="70%"
              flexDirection="row"
              justifyContent="space-between"
            >
              <Box width="50%">
                <LiveEditorWithReset originalCode={basicQueryExample} />
              </Box>
              <Box width="45%">
                <LiveError />
                <LivePreview />
              </Box>
            </FlexBox>
          </LiveProvider>
        </Slide>

        {/* Mutations */}
        <Slide>
          <Heading fontSize="h2" color="primary">
            Mutations
          </Heading>
          <Text fontSize="h4" color="secondary" margin="20px 0">
            Mutations are used to modify server state (POST, PUT, DELETE
            requests)
          </Text>
          <LiveProvider code={mutationExample} scope={scope} noInline={false}>
            <FlexBox
              height="60%"
              flexDirection="row"
              justifyContent="space-between"
            >
              <Box width="50%">
                <LiveEditorWithReset originalCode={mutationExample} />
              </Box>
              <Box width="45%">
                <LiveError />
                <LivePreview />
              </Box>
            </FlexBox>
          </LiveProvider>
        </Slide>

        {/* Infinite Queries */}
        <Slide>
          <Heading fontSize="h2" color="primary">
            Infinite Queries
          </Heading>
          <Text fontSize="h4" color="secondary" margin="20px 0">
            Perfect for pagination and infinite scrolling
          </Text>
          <LiveProvider
            code={infiniteQueryExample}
            scope={scope}
            noInline={false}
          >
            <FlexBox
              height="60%"
              flexDirection="row"
              justifyContent="space-between"
            >
              <Box width="50%">
                <LiveEditorWithReset originalCode={infiniteQueryExample} />
              </Box>
              <Box width="45%">
                <LiveError />

                <LivePreview />
              </Box>
            </FlexBox>
          </LiveProvider>
        </Slide>

        {/* Caching */}
        <Slide>
          <Heading fontSize="h2" color="primary">
            Caching
          </Heading>
          <Text fontSize="h4" color="secondary" margin="20px 0">
            Smart caching with configurable stale time and cache time
          </Text>

          <LiveProvider code={cachingExample} scope={scope} noInline={false}>
            <FlexBox
              height="60%"
              flexDirection="row"
              justifyContent="space-between"
            >
              <Box width="50%">
                <LiveEditorWithReset originalCode={cachingExample} />
              </Box>
              <Box width="45%">
                <LiveError />
                <LivePreview />
              </Box>
            </FlexBox>
          </LiveProvider>
        </Slide>

        {/* Optimistic Updates */}
        <Slide>
          <Heading fontSize="h2" color="primary">
            Optimistic Updates
          </Heading>
          <Text fontSize="h4" color="secondary" margin="20px 0">
            Update UI immediately while mutation is in progress
          </Text>

          <LiveProvider
            code={optimisticUpdateExample}
            scope={scope}
            noInline={false}
          >
            <FlexBox
              height="60%"
              flexDirection="row"
              justifyContent="space-between"
            >
              <Box width="50%">
                <LiveEditorWithReset originalCode={optimisticUpdateExample} />
              </Box>
              <Box width="45%">
                <LiveError />
                <LivePreview />
              </Box>
            </FlexBox>
          </LiveProvider>
        </Slide>

        {/* Prefetching */}
        <Slide>
          <Heading fontSize="h2" color="primary">
            Prefetching
          </Heading>
          <Text fontSize="h4" color="secondary" margin="20px 0">
            Load data before it's needed for better UX
          </Text>

          <LiveProvider
            code={prefetchingExample}
            scope={scope}
            noInline={false}
          >
            <FlexBox
              height="60%"
              flexDirection="row"
              justifyContent="space-between"
            >
              <Box width="50%">
                <LiveEditorWithReset originalCode={prefetchingExample} />
              </Box>
              <Box width="45%">
                <LiveError />
                <LivePreview />
              </Box>
            </FlexBox>
          </LiveProvider>
        </Slide>

        {/* Key Features */}

        {/* Thank You */}
        <Slide>
          <FlexBox
            height="100%"
            flexDirection="column"
            justifyContent="center"
            alignItems="center"
            className="border"
          >
            <Heading fontSize="h1" color="primary">
              Thank You!
            </Heading>
            <Text fontSize="h3" color="secondary" margin="20px 0">
              Questions?
            </Text>
            <Text fontSize="h4" margin="20px 0">
              🚀 Start building amazing apps with React Query!
            </Text>
          </FlexBox>
        </Slide>
      </Deck>
    </QueryClientProvider>
  );
}

const container = document.getElementById("root");
const root = createRoot(container);
root.render(<Presentation />);
