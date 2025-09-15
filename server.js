const express = require("express");
const fs = require("fs").promises;
const path = require("path");
const cors = require("cors");

const app = express();
const PORT = 3011;
const TODOS_FILE = path.join(__dirname, "todos.json");

// Middleware
app.use(cors());
app.use(express.json());

// Initialize todos file if it doesn't exist
async function initializeTodosFile() {
  try {
    await fs.access(TODOS_FILE);
  } catch {
    // File doesn't exist, create it with initial data
    const initialTodos = [
      { id: 1, title: "Learn React Query", completed: false },
      { id: 2, title: "Build amazing apps", completed: true },
      { id: 3, title: "Share knowledge", completed: false },
    ];
    await fs.writeFile(TODOS_FILE, JSON.stringify(initialTodos, null, 2));
  }
}

// Read todos from file
async function readTodos() {
  try {
    const data = await fs.readFile(TODOS_FILE, "utf8");
    return JSON.parse(data);
  } catch (error) {
    console.error("Error reading todos:", error);
    return [];
  }
}

// Write todos to file
async function writeTodos(todos) {
  try {
    await fs.writeFile(TODOS_FILE, JSON.stringify(todos, null, 2));
  } catch (error) {
    console.error("Error writing todos:", error);
    throw error;
  }
}

// GET /api/todos - Get all todos (with optional pagination)
app.get("/api/todos", async (req, res) => {
  try {
    const { page = 0, limit = 10 } = req.query;
    const todos = await readTodos();

    const startIndex = parseInt(page) * parseInt(limit);
    const endIndex = startIndex + parseInt(limit);
    const paginatedTodos = todos.slice(startIndex, endIndex);

    const hasMore = endIndex < todos.length;

    await new Promise((resolve) => setTimeout(resolve, 1000));

    res.json({
      todos: paginatedTodos,
      hasMore,
      total: todos.length,
      page: parseInt(page),
      limit: parseInt(limit),
    });
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch todos" });
  }
});

// POST /api/todos - Create a new todo
app.post("/api/todos", async (req, res) => {
  try {
    const { title, completed = false } = req.body;

    if (!title || typeof title !== "string") {
      return res
        .status(400)
        .json({ error: "Title is required and must be a string" });
    }

    const todos = await readTodos();
    const newTodo = {
      id: Math.max(...todos.map((t) => t.id), 0) + 1,
      title: title.trim(),
      completed,
    };

    todos.push(newTodo);
    await writeTodos(todos);

    res.status(201).json(newTodo);
  } catch (error) {
    res.status(500).json({ error: "Failed to create todo" });
  }
});

// PUT /api/todos/:id - Update a todo
app.put("/api/todos/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { title, completed } = req.body;

    const todos = await readTodos();
    const todoIndex = todos.findIndex((t) => t.id === parseInt(id));

    if (todoIndex === -1) {
      return res.status(404).json({ error: "Todo not found" });
    }

    todos[todoIndex] = {
      ...todos[todoIndex],
      ...(title !== undefined && { title: title.trim() }),
      ...(completed !== undefined && { completed }),
    };

    await writeTodos(todos);
    res.json(todos[todoIndex]);
  } catch (error) {
    res.status(500).json({ error: "Failed to update todo" });
  }
});

// DELETE /api/todos/:id - Delete a todo
app.delete("/api/todos/:id", async (req, res) => {
  try {
    const { id } = req.params;

    const todos = await readTodos();
    const todoIndex = todos.findIndex((t) => t.id === parseInt(id));

    if (todoIndex === -1) {
      return res.status(404).json({ error: "Todo not found" });
    }

    todos.splice(todoIndex, 1);
    await writeTodos(todos);

    res.status(204).send();
  } catch (error) {
    res.status(500).json({ error: "Failed to delete todo" });
  }
});

// Health check endpoint
app.get("/api/health", (req, res) => {
  res.json({ status: "OK", message: "Todo API is running" });
});

// Start server
async function startServer() {
  await initializeTodosFile();

  app.listen(PORT, () => {
    console.log(`🚀 Todo API server running on http://localhost:${PORT}`);
    console.log(`📁 Todos stored in: ${TODOS_FILE}`);
    console.log(`🔗 Health check: http://localhost:${PORT}/api/health`);
  });
}

startServer().catch(console.error);
