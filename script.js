
// ------------------------------------------------------------------
// CONFIGURATION
// ------------------------------------------------------------------
// 🛑 IMPORTANT: Replace these with your actual Supabase project URL and Anon Key
const supabaseUrl = 'https://zuqnyxuanozeshmsddhx.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inp1cW55eHVhbm96ZXNobXNkZGh4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTk2NjEyODIsImV4cCI6MjA3NTIzNzI4Mn0.HXTUbD0PY61T6Z2WRuJNb53ZqM-4mMDxH7VeGMvKGUE';

// Initialize Supabase client
const supabaseLib = window.supabase || window.Supabase;
if (!supabaseLib) {
    console.error('Supabase library not found. Check your CDN script tag.');
}
const supabaseClient = supabaseLib.createClient(supabaseUrl, supabaseKey);

// ------------------------------------------------------------------
// APP LOGIC
// ------------------------------------------------------------------

const usersContainer = document.getElementById('users-container');

async function fetchAndRenderDashboard() {
    try {
        console.log('Fetching data...');

        // 1. Fetch all users
        const { data: users, error: usersError } = await supabaseClient
            .from('siya_users')
            .select('*');

        if (usersError) throw usersError;

        // 2. Fetch all tasks that are assigned
        const { data: tasks, error: tasksError } = await supabaseClient
            .from('siya_tasks')
            .select('*')
            .not('assigned_to', 'is', null)
            .order('due_date', { ascending: true }); // Order by date for easy sorting later

        if (tasksError) throw tasksError;

        console.log(`Fetched ${users.length} users and ${tasks.length} tasks.`);

        // 3. Group tasks by user
        const usersWithTasks = users.map(user => {
            const userTasks = tasks.filter(task => task.assigned_to === user.id);
            return { ...user, tasks: userTasks };
        });

        // 4. Render
        renderDashboard(usersWithTasks);

    } catch (error) {
        console.error('Error fetching data:', error);
        usersContainer.innerHTML = `
            <div class="error-message">
                <h3>Error loading dashboard</h3>
                <p>${error.message}</p>
                <p>Please check your console and ensure Supabase credentials are correct.</p>
            </div>
        `;
    }
}

// Subscribe to Realtime changes
function setupRealtimeSubscription() {
    const channel = supabaseClient.channel('dashboard-changes')
        .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'siya_tasks' },
            (payload) => {
                console.log('Change received on siya_tasks:', payload);
                fetchAndRenderDashboard();
            }
        )
        .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'siya_users' },
            (payload) => {
                console.log('Change received on siya_users:', payload);
                fetchAndRenderDashboard();
            }
        )
        .subscribe();

    console.log('Realtime subscription set up.');
}

// Update Task Status
async function updateTaskStatus(taskId, isChecked) {
    const newStatus = isChecked ? 'Completed' : 'Pending';
    console.log(`Updating task ${taskId} to ${newStatus}`);

    try {
        const { error } = await supabaseClient
            .from('siya_tasks')
            .update({ task_status: newStatus })
            .eq('id', taskId);

        if (error) throw error;
        // No need to manually refresh, Realtime should catch it.

    } catch (err) {
        console.error('Error updating task:', err);
        alert('Failed to update task status. See console for details.');
        // Revert toggle if needed (complex without re-render, keeping it simple for now)
    }
}
// Expose to window so onclick works
window.updateTaskStatus = updateTaskStatus;

function renderDashboard(users) {
    usersContainer.innerHTML = ''; // Clear loading state

    if (users.length === 0) {
        usersContainer.innerHTML = '<div class="empty-state">No users found.</div>';
        return;
    }

    users.forEach(user => {
        const userCard = document.createElement('div');
        userCard.className = 'user-card';

        // Header
        const header = document.createElement('div');
        header.className = 'user-header';
        header.innerHTML = `
            <h2>${escapeHtml(user.name || 'Unknown User')}</h2>
            <small style="color: var(--text-secondary); display: block; margin-top: 0.25rem;">
                Phone: ${escapeHtml(user.phone_number || 'N/A')}
            </small>
        `;
        userCard.appendChild(header);

        // Tasks List
        const taskList = document.createElement('div');
        taskList.className = 'task-list';

        if (user.tasks.length > 0) {
            // Group tasks
            const groupedTasks = groupTasksByDate(user.tasks);

            // Render groups
            const groups = ['Overdue', 'Today', 'This Week', 'This Month', 'Later', 'No Date'];

            groups.forEach(groupName => {
                const tasksInGroup = groupedTasks[groupName] || [];
                if (tasksInGroup.length > 0) {

                    // Group Header
                    const groupHeader = document.createElement('div');
                    groupHeader.className = 'group-header';
                    groupHeader.innerText = groupName;
                    taskList.appendChild(groupHeader);

                    // Tasks
                    tasksInGroup.forEach(task => {
                        const taskItem = createTaskItem(task);
                        taskList.appendChild(taskItem);
                    });
                }
            });

        } else {
            taskList.innerHTML = `
                <div class="empty-state">
                    No tasks assigned
                </div>
            `;
        }

        userCard.appendChild(taskList);
        usersContainer.appendChild(userCard);
    });
}

function createTaskItem(task) {
    const taskItem = document.createElement('div');
    taskItem.className = 'task-item';

    const dueDate = task.due_date ? new Date(task.due_date).toLocaleDateString() : 'No date';
    const isCompleted = task.task_status && (task.task_status.toLowerCase() === 'completed' || task.task_status.toLowerCase() === 'done');

    // Status text to show if not completed/pending logic is weird, sticking to the toggle
    // User requested toggle for Pending/Completed.

    taskItem.innerHTML = `
        <div class="task-info">
            <span class="task-title" style="${isCompleted ? 'text-decoration: line-through; color: var(--text-secondary);' : ''}">${escapeHtml(task.task_title)}</span>
            ${task.description ? `<p class="task-description">${escapeHtml(task.description)}</p>` : ''}
        </div>
        
        <div class="task-status-container">
            <span class="task-date" style="font-size: 0.75rem; color: var(--text-secondary); margin-right: 0.5rem;">${dueDate}</span>
            <label class="toggle-switch">
                <input type="checkbox" ${isCompleted ? 'checked' : ''} onchange="updateTaskStatus('${task.id}', this.checked)">
                <span class="slider"></span>
            </label>
        </div>
    `;
    return taskItem;
}

// ------------------------------------------------------------------
// DATE HELPERS
// ------------------------------------------------------------------

function groupTasksByDate(tasks) {
    const groups = {
        'Overdue': [],
        'Today': [],
        'This Week': [],
        'This Month': [],
        'Later': [],
        'No Date': []
    };

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Calculate week bounds
    const startOfWeek = new Date(today);
    startOfWeek.setDate(today.getDate() - today.getDay()); // Sunday
    const endOfWeek = new Date(today);
    endOfWeek.setDate(today.getDate() + (6 - today.getDay())); // Saturday

    // Calculate month bounds
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const endOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);

    tasks.forEach(task => {
        if (!task.due_date) {
            groups['No Date'].push(task);
            return;
        }

        const taskDate = new Date(task.due_date);
        taskDate.setHours(0, 0, 0, 0);

        if (taskDate < today) {
            groups['Overdue'].push(task);
        } else if (taskDate.getTime() === today.getTime()) {
            groups['Today'].push(task);
        } else if (taskDate <= endOfWeek) {
            groups['This Week'].push(task);
        } else if (taskDate <= endOfMonth) {
            groups['This Month'].push(task);
        } else {
            groups['Later'].push(task);
        }
    });

    return groups;
}

// Helper: Escape HTML to prevent XSS
function escapeHtml(str) {
    if (!str) return '';
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// Start
document.addEventListener('DOMContentLoaded', () => {
    fetchAndRenderDashboard();
    setupRealtimeSubscription();
});
