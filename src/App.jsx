import { Gantt, ViewMode } from 'gantt-task-react'
import 'gantt-task-react/dist/index.css'
import moment from 'moment'
import { useMemo, useState } from 'react'
import * as XLSX from 'xlsx'
import './App.css'

const initialTasks = [
  {
    type: 'project',
    id: '1',
    name: 'Launch React Gantt',
    start: new Date(2026, 2, 1),
    end: new Date(2026, 2, 15),
    progress: 40,
    status: 'On Track',
  },
  // {
  //   type: 'task',
  //   id: '1.1',
  //   name: 'Design UI',
  //   start: new Date(2026, 2, 1),
  //   end: new Date(2026, 2, 4),
  //   progress: 100,
  //   status: 'Done',
  //   project: '1',
  // },
  // {
  //   type: 'task',
  //   id: '1.2',
  //   name: 'Implement core',
  //   start: new Date(2026, 2, 5),
  //   end: new Date(2026, 2, 10),
  //   progress: 70,
  //   status: 'In Progress',
  //   project: '1',
  // },
  // {
  //   type: 'milestone',
  //   id: '1.3',
  //   name: 'First release',
  //   start: new Date(2026, 2, 15),
  //   end: new Date(2026, 2, 15),
  //   progress: 0,
  //   status: 'Planned',
  //   project: '1',
  // },
]

const safeDate = (value) => {
  if (!value) return new Date()
  const m = moment(value)
  return m.isValid() ? m.toDate() : new Date()
}

const formatDate = (value) => {
  const m = moment(value)
  return m.isValid() ? m.format('DD-MMM-YYYY') : '-'
}

const normalizeImportedTask = (raw) => {
  const id = `${raw.id ?? raw.task_id ?? raw.wbs_code ?? Math.random().toString(36).slice(2)}`
  const parent = raw.parent_task_id ?? raw.parent ?? ''
  const wbs = raw.wbs_code ?? ''
  let parentProject = parent || ''
  if (!parentProject && wbs && wbs.includes('.')) {
    const parts = wbs.split('.')
    parts.pop()
    parentProject = parts.join('.')
  }

  const taskType = (raw.task_type ?? raw.type ?? 'task').toString().toLowerCase()
  const isMilestoneFlag = (raw.is_milestone ?? '').toString().toLowerCase()

  const isMilestone =
    taskType === 'milestone' ||
    (taskType === 'summary' && isMilestoneFlag === 'yes') ||
    (taskType === 'project' && isMilestoneFlag === 'yes')
  
  const actualType = isMilestone ? 'milestone' : taskType === 'project' ? 'project' : 'task'

  const deps = (raw.dependency_task_ids ?? raw.dependencies ?? '').toString().split(/[;,\s]+/).filter(Boolean)

  return {
    type: actualType,
    id,
    task_id: id,
    task_name: raw.task_name ?? raw.name ?? raw.title ?? `Task ${id}`,
    task_type: raw.task_type ?? raw.type ?? actualType,
    parent_task_id: parent || '',
    wbs_code: wbs || '',
    start: safeDate(raw.start_date || raw.start || raw.Start || raw.startDate),
    end: safeDate(raw.end_date || raw.end || raw.End || raw.endDate),
    progress: Number(raw.progress_percent ?? raw.progress ?? raw.Progress ?? 0),
    status: raw.status || raw.Status || 'Not set',
    project: parentProject || undefined,
    dependencies: deps,
    duration_days: Number(raw.duration_days ?? raw.Duration ?? 0),
    priority: raw.priority ?? raw.Priority ?? '',
    notes: raw.notes ?? raw.Notes ?? '',
    isMilestone: isMilestone,
    assigned_user: raw.assigned_user || raw.assignee || undefined,
  }
}

function App() {
  const [tasks, setTasks] = useState(initialTasks)
  const [newTask, setNewTask] = useState({ name: '', task_type: 'task', start: '', end: '', progress: 0, status: 'Planned', parent: '', assigned_user: '' })
  const [selectedTaskId, setSelectedTaskId] = useState('')

  const selectedTask = useMemo(() => tasks.find((t) => t.id === selectedTaskId), [tasks, selectedTaskId])

  const addTask = () => {
    if (!newTask.name || !newTask.start || !newTask.end) return
    const isMilestone = newTask.start === newTask.end
    const task = {
      type: newTask.task_type === 'milestone' ? 'milestone' : 'task',
      id: `${Date.now()}`,
      name: newTask.name,
      start: new Date(newTask.start),
      end: new Date(newTask.end),
      progress: Number(newTask.progress ?? 0),
      status: newTask.status,
      project: newTask.parent || undefined,
      assigned_user: newTask.assigned_user || undefined,
      task_name: newTask.name,
      task_type: newTask.task_type || (isMilestone ? 'milestone' : 'task'),
      duration_days: Math.max(0, Math.round((new Date(newTask.end) - new Date(newTask.start)) / (1000 * 60 * 60 * 24) + 1)),
      priority: newTask.priority || '',
      notes: newTask.notes || '',
      dependencies: newTask.dependencies?.split(/[;,\s]+/).filter(Boolean) || [],
      parent_task_id: newTask.parent || '',
      wbs_code: newTask.wbs_code || '',
      isMilestone: newTask.task_type === 'milestone' || isMilestone,
    }
    setTasks((prev) => [...prev, task])
    setNewTask({ name: '', start: '', end: '', progress: 0, status: 'Planned', parent: '', assigned_user: '' })
  }

  const updateSelectedTask = (field, value) => {
    setTasks((prev) =>
      prev.map((task) =>
        task.id !== selectedTaskId
          ? task
          : {
              ...task,
              [field]: field === 'progress' ? Number(value) : field === 'start' || field === 'end' ? safeDate(value) : value,
              type: field === 'start' || field === 'end' ? (safeDate(field === 'start' ? value : task.start).toISOString() === safeDate(field === 'end' ? value : task.end).toISOString() ? 'milestone' : task.type) : task.type,
            }
      )
    )
  }

  const handleTaskDateChange = (task) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, start: task.start, end: task.end, type: task.start.toISOString() === task.end.toISOString() ? 'milestone' : task.type } : t))
    )
    return true
  }

  const handleTaskProgressChange = (task) => {
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, progress: task.progress } : t)))
    return true
  }

  const handleTaskDelete = (task) => {
    setTasks((prev) => prev.filter((t) => t.id !== task.id))
    if (selectedTaskId === task.id) setSelectedTaskId('')
    return true
  }

  const handleTaskSelect = (task) => {
    setSelectedTaskId(task.id)
  }

  const handleTaskDoubleClick = (task) => {
    setSelectedTaskId(task.id)
  }

  const handleFileUpload = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return

    if (/\.json$/i.test(file.name)) {
      const text = await file.text()
      const parsed = JSON.parse(text)
      const sourceTasks = Array.isArray(parsed.tasks) ? parsed.tasks : Array.isArray(parsed) ? parsed : []
      const parsedTasks = sourceTasks.map(normalizeImportedTask)
      setTasks(parsedTasks)
      return
    }

    if (/\.xlsx?$/.test(file.name)) {
      const arrayBuffer = await file.arrayBuffer()
      const workbook = XLSX.read(arrayBuffer, { type: 'array' })
      const firstSheet = workbook.SheetNames[0]
      if (!firstSheet) return
      const sheet = workbook.Sheets[firstSheet]
      const rawData = XLSX.utils.sheet_to_json(sheet, { defval: '' })
      const parsedTasks = rawData.map(normalizeImportedTask)
      setTasks(parsedTasks)
      return
    }

    alert('Please upload a JSON or XLSX file')
  }

  const statusset = ['Planned', 'In Progress', 'Done', 'On Hold', 'Canceled']

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 p-4">
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold">React Gantt Project Planner</h1>
        <input type="file" accept=".json,.xlsx,.xls" onChange={handleFileUpload} className="rounded border p-2" />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-lg bg-white p-4 shadow">
          <h2 className="mb-2 text-xl font-semibold">Add new task / milestone</h2>
          <div className="space-y-2">
            <select className="w-full rounded border p-2" value={newTask.name} onChange={(e) => setNewTask((s) => ({ ...s, name: e.target.value }))}>
              <option value="">Select task name</option>
              {tasks.map((task) => (
                <option key={task.id} value={task.task_name || task.name || task.id}>
                  {task.task_name || task.name || task.id}
                </option>
              ))}
              <option value="Column Casting">Column Casting</option>
              <option value="Foundation Work">Foundation Work</option>
              <option value="Steel Setup">Steel Setup</option>
            </select>
            <select className="w-full rounded border p-2" value={newTask.task_type} onChange={(e) => setNewTask((s) => ({ ...s, task_type: e.target.value }))}>
              <option value="task">task</option>
              <option value="milestone">milestone</option>
              <option value="project">project</option>
              <option value="summary">summary</option>
            </select>
            <input
              className="w-full rounded border p-2"
              placeholder="Assigned users"
              value={newTask.assigned_user}
              onChange={(e) => setNewTask((s) => ({ ...s, assigned_user: e.target.value }))}
            />
            <div className="grid grid-cols-2 gap-2">
              <input type="date" className="rounded border p-2" value={newTask.start} onChange={(e) => setNewTask((s) => ({ ...s, start: e.target.value }))} />
              <input type="date" className="rounded border p-2" value={newTask.end} onChange={(e) => setNewTask((s) => ({ ...s, end: e.target.value }))} />
            </div>
            <input type="number" min={0} max={100} className="w-full rounded border p-2" value={newTask.progress} onChange={(e) => setNewTask((s) => ({ ...s, progress: Number(e.target.value) }))} placeholder="Progress %" />
            <select className="w-full rounded border p-2" value={newTask.status} onChange={(e) => setNewTask((s) => ({ ...s, status: e.target.value }))}>
              {statusset.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
            <select className="w-full rounded border p-2" value={newTask.parent} onChange={(e) => setNewTask((s) => ({ ...s, parent: e.target.value }))}>
              <option value="">No parent</option>
              {tasks.map((task) => (
                <option key={task.id} value={task.id}>
                  {task.name} ({task.id})
                </option>
              ))}
            </select>
            <button className="w-full rounded bg-blue-600 p-2 text-white hover:bg-blue-700" onClick={addTask}>
              Add task / milestone
            </button>
          </div>
        </div>

        <div className="md:col-span-2 rounded-lg bg-white p-4 shadow">
          <h2 className="mb-2 text-xl font-semibold">Task edit panel</h2>
          <div className="mb-3 flex flex-wrap gap-2">
            <select className="rounded border p-2" value={selectedTaskId} onChange={(e) => setSelectedTaskId(e.target.value)}>
              <option value="">Select task to edit</option>
              {tasks.map((task) => (
                <option key={task.id} value={task.id}>
                  {task.name} ({task.id})
                </option>
              ))}
            </select>
            {selectedTask && (
              <button
                className="rounded bg-red-500 px-3 py-2 text-white hover:bg-red-600"
                onClick={() => {
                  setTasks((prev) => prev.filter((t) => t.id !== selectedTaskId))
                  setSelectedTaskId('')
                }}
              >
                Delete selected task
              </button>
            )}
          </div>

          {selectedTask ? (
            <div className="grid gap-2 md:grid-cols-2">
              <input className="rounded border p-2" value={selectedTask.name} onChange={(e) => updateSelectedTask('name', e.target.value)} />
              <input type="date" className="rounded border p-2" value={selectedTask.start.toISOString().slice(0, 10)} onChange={(e) => updateSelectedTask('start', e.target.value)} />
              <input type="date" className="rounded border p-2" value={selectedTask.end.toISOString().slice(0, 10)} onChange={(e) => updateSelectedTask('end', e.target.value)} />
              <input type="number" className="rounded border p-2" min={0} max={100} value={selectedTask.progress} onChange={(e) => updateSelectedTask('progress', e.target.value)} />
              <select className="rounded border p-2" value={selectedTask.status} onChange={(e) => updateSelectedTask('status', e.target.value)}>
                {statusset.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <p className="rounded border bg-slate-50 p-2">Select a task to edit its fields.</p>
          )}
        </div>
      </div>

      <div className="mt-4 rounded-lg bg-white p-4 shadow">
        <h2 className="mb-2 text-xl font-semibold">Gantt chart</h2>
        <div className="w-full overflow-hidden rounded border" style={{ maxHeight: '760px' }}>
          <div className="w-full overflow-y-auto" style={{ maxHeight: '720px' }}>
            <div className="w-fit min-w-full overflow-x-auto" style={{ minWidth: '960px' }}>
              {tasks.length ? (
                <Gantt
                  tasks={tasks}
                  viewMode={ViewMode.Day}
                  onDateChange={handleTaskDateChange}
                  onProgressChange={handleTaskProgressChange}
                  onDelete={handleTaskDelete}
                  onClick={handleTaskSelect}
                  onDoubleClick={handleTaskDoubleClick}
                  listCellWidth="220px"
                  columnWidth={80}
                  ganttHeight={560}
                />
              ) : (
                <div className="p-4 text-sm text-slate-500">No tasks loaded yet. Add tasks or import JSON/XLSX.</div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-lg bg-white p-4 shadow">
        <h3 className="mb-2 font-semibold">Imported Task Preview</h3>
        <div className="overflow-x-auto">
          <table className="min-w-full table-auto border-collapse text-sm">
            <thead className="bg-slate-100">
              <tr>
                <th className="border px-2 py-1">Task_ID</th>
                <th className="border px-2 py-1">Parent_Task_ID</th>
                <th className="border px-2 py-1">WBS Code</th>
                <th className="border px-2 py-1">Task_Name</th>
                <th className="border px-2 py-1">task_type</th>
                <th className="border px-2 py-1">start_date</th>
                <th className="border px-2 py-1">end_date</th>
                <th className="border px-2 py-1">duration_days</th>
                <th className="border px-2 py-1">progress_person</th>
                <th className="border px-2 py-1">assigned_users</th>
                <th className="border px-2 py-1">dependency_task</th>
                <th className="border px-2 py-1">priority</th>
                <th className="border px-2 py-1">is_Milestone</th>
                <th className="border px-2 py-1">Status</th>
                <th className="border px-2 py-1">Notes</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((task) => (
                <tr key={task.id} className={ task.isMilestone ? 'bg-yellow-50' : ''}>
                  <td className="border px-2 py-1">{task.task_id || task.id}</td>
                  <td className="border px-2 py-1">{task.parent_task_id || '-'}</td>
                  <td className="border px-2 py-1">{task.wbs_code || '-'}</td>
                  <td className="border px-2 py-1">{task.task_name || task.name}</td>
                  <td className="border px-2 py-1">{task.task_type || task.type}</td>
                  <td className="border px-2 py-1">{formatDate(task.start)}</td>
                  <td className="border px-2 py-1">{formatDate(task.end)}</td>
                  <td className="border px-2 py-1">{task.duration_days || '-'}</td>
                  <td className="border px-2 py-1">{task.progress || 0}</td>
                  <td className="border px-2 py-1">{task.assigned_user || '-'}</td>
                  <td className="border px-2 py-1">{(task.dependencies || []).join(', ') || '-'}</td>
                  <td className="border px-2 py-1">{task.priority || '-'}</td>
                  <td className="border px-2 py-1">{task.isMilestone ? 'Yes' : 'No'}</td>
                  <td className="border px-2 py-1">{task.status}</td>
                  <td className="border px-2 py-1">{task.notes || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

export default App
