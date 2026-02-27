import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';

const PRIORITIES = ['HIGH PRIORITY', 'WORK', 'PERSONAL'];

export default function TodoList({ user }) {
    const [todos, setTodos] = useState([]);
    const [newTitle, setNewTitle] = useState('');
    const [newPriority, setNewPriority] = useState('PERSONAL');
    const [showForm, setShowForm] = useState(false);

    useEffect(() => {
        fetchTodos();
    }, []);

    const fetchTodos = async () => {
        const { data } = await supabase
            .from('todos')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false });

        if (data) setTodos(data);
    };

    const addTodo = async (e) => {
        e.preventDefault();
        if (!newTitle.trim()) return;

        const { data } = await supabase
            .from('todos')
            .insert({
                user_id: user.id,
                title: newTitle.trim(),
                priority: newPriority,
            })
            .select()
            .single();

        if (data) {
            setTodos((prev) => [data, ...prev]);
            setNewTitle('');
            setShowForm(false);
        }
    };

    const toggleTodo = async (todo) => {
        const newCompleted = !todo.completed;
        const newPriorityVal = newCompleted ? 'DONE' : todo.priority === 'DONE' ? 'PERSONAL' : todo.priority;

        await supabase
            .from('todos')
            .update({ completed: newCompleted, priority: newPriorityVal })
            .eq('id', todo.id);

        setTodos((prev) =>
            prev.map((t) =>
                t.id === todo.id
                    ? { ...t, completed: newCompleted, priority: newPriorityVal }
                    : t
            )
        );
    };

    const deleteTodo = async (id) => {
        await supabase.from('todos').delete().eq('id', id);
        setTodos((prev) => prev.filter((t) => t.id !== id));
    };

    const getPriorityClass = (priority) => {
        switch (priority) {
            case 'HIGH PRIORITY': return 'priority-high';
            case 'WORK': return 'priority-work';
            case 'DONE': return 'priority-done';
            default: return 'priority-personal';
        }
    };

    return (
        <div className="card todo-list">
            <div className="card-header-sm">
                <h3>To-Do List</h3>
                <button className="icon-add-btn" onClick={() => setShowForm(!showForm)}>
                    +
                </button>
            </div>

            {showForm && (
                <form className="add-form compact" onSubmit={addTodo}>
                    <input
                        type="text"
                        className="input"
                        placeholder="What needs to be done?"
                        value={newTitle}
                        onChange={(e) => setNewTitle(e.target.value)}
                        autoFocus
                    />
                    <div className="form-row">
                        <select
                            className="select"
                            value={newPriority}
                            onChange={(e) => setNewPriority(e.target.value)}
                        >
                            {PRIORITIES.map((p) => (
                                <option key={p} value={p}>{p}</option>
                            ))}
                        </select>
                        <button type="submit" className="btn-primary btn-sm">Add</button>
                    </div>
                </form>
            )}

            <div className="todo-items">
                {todos.map((todo) => (
                    <div key={todo.id} className={`todo-item ${todo.completed ? 'completed' : ''}`}>
                        <label className="checkbox-container todo-checkbox">
                            <input
                                type="checkbox"
                                checked={todo.completed}
                                onChange={() => toggleTodo(todo)}
                            />
                            <span className={`checkmark ${todo.completed ? 'checked-accent' : ''}`}></span>
                        </label>
                        <div className="todo-content">
                            <span className={`todo-title ${todo.completed ? 'line-through' : ''}`}>
                                {todo.title}
                            </span>
                            <span className={`todo-priority ${getPriorityClass(todo.priority)}`}>
                                {todo.priority}
                            </span>
                        </div>
                        <button className="delete-btn-sm" onClick={() => deleteTodo(todo.id)}>×</button>
                    </div>
                ))}
                {todos.length === 0 && (
                    <p className="empty-state-sm">No to-dos yet. Click + to add one!</p>
                )}
            </div>
        </div>
    );
}
