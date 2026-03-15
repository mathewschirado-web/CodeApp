import { useEffect, useState, useRef } from 'react'
import './App.css'

type ExpenseEntry = {
  id: string
  date: string
  createdBy?: string
  status?: string
  approvedBy?: string
  approvedAt?: string
  description: string
  code: string
  amount: number
  imageUrl: string
  fileName?: string
}

function App() {
  const apiBase = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:7071/api'
  const [currentUser, setCurrentUser] = useState('')
  const [currentRole, setCurrentRole] = useState<'Employee' | 'Manager'>('Employee')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [description, setDescription] = useState('')
  const [expenseCode, setExpenseCode] = useState('')
  const [amount, setAmount] = useState('')
  const [capturedImage, setCapturedImage] = useState<string | null>(null)
  const [isCameraOpen, setIsCameraOpen] = useState(false)
  const [expenses, setExpenses] = useState<ExpenseEntry[]>([])
  const [page, setPage] = useState(1)
  const pageSize = 20
  const [filterCategory, setFilterCategory] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [filterStartDate, setFilterStartDate] = useState('')
  const [filterEndDate, setFilterEndDate] = useState('')
  const [filterMinAmount, setFilterMinAmount] = useState('')
  const [filterMaxAmount, setFilterMaxAmount] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const expenseCodes = [
    { value: 'office_supplies', label: 'Office Supplies' },
    { value: 'travel', label: 'Travel' },
    { value: 'meals', label: 'Meals & Entertainment' },
    { value: 'software', label: 'Software & Tools' },
    { value: 'training', label: 'Training & Education' },
    { value: 'other', label: 'Other' }
  ]

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) {
      setSelectedFile(file)
      setCapturedImage(null)
    }
  }

  const openCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true })
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        setIsCameraOpen(true)
      }
    } catch (error) {
      console.error('Error accessing camera:', error)
      alert('Unable to access camera. Please check permissions.')
    }
  }

  const captureImage = () => {
    if (videoRef.current && canvasRef.current) {
      const canvas = canvasRef.current
      const video = videoRef.current
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight
      const ctx = canvas.getContext('2d')
      if (ctx) {
        ctx.drawImage(video, 0, 0)
        const imageDataUrl = canvas.toDataURL('image/jpeg')
        setCapturedImage(imageDataUrl)
        setSelectedFile(null)

        const stream = video.srcObject as MediaStream
        stream?.getTracks().forEach((track) => track.stop())
        setIsCameraOpen(false)
      }
    }
  }

  const closeCamera = () => {
    if (videoRef.current) {
      const stream = videoRef.current.srcObject as MediaStream
      stream?.getTracks().forEach((track) => track.stop())
    }
    setIsCameraOpen(false)
  }

  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result)
        } else {
          reject(new Error('Unable to read file as string'))
        }
      }
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(file)
    })

  useEffect(() => {
    const storedUser = localStorage.getItem('expenseAppUser')
    if (storedUser) {
      setCurrentUser(storedUser)
    }

    const storedRole = localStorage.getItem('expenseAppRole')
    if (storedRole === 'Manager' || storedRole === 'Employee') {
      setCurrentRole(storedRole)
    }

    const loadExpenses = async () => {
      setIsLoading(true)
      try {
        const params = new URLSearchParams()
        params.set('page', String(page))
        params.set('pageSize', String(pageSize))
        if (filterCategory) params.set('category', filterCategory)
        if (filterStatus) params.set('status', filterStatus)
        if (filterStartDate) params.set('startDate', filterStartDate)
        if (filterEndDate) params.set('endDate', filterEndDate)
        if (filterMinAmount) params.set('minAmount', filterMinAmount)
        if (filterMaxAmount) params.set('maxAmount', filterMaxAmount)

        const response = await fetch(`${apiBase}/GetExpenses?${params.toString()}`, {
          headers: {
            'x-user-name': currentUser,
            'x-user-role': currentRole
          }
        })
        if (response.ok) {
          const data = await response.json()
          if (Array.isArray(data.items)) {
            setExpenses(data.items)
          } else {
            setExpenses(data)
          }
          return
        }
      } catch {
        // ignore
      } finally {
        setIsLoading(false)
      }

      const stored = localStorage.getItem('expenseEntries')
      if (stored) {
        try {
          setExpenses(JSON.parse(stored))
        } catch {
          // ignore parse failures
        }
      }
    }

    void loadExpenses()
  }, [apiBase, page, pageSize, filterCategory, filterStatus, filterStartDate, filterEndDate, filterMinAmount, filterMaxAmount])

  useEffect(() => {
    localStorage.setItem('expenseEntries', JSON.stringify(expenses))
  }, [expenses])

  useEffect(() => {
    if (currentUser) {
      localStorage.setItem('expenseAppUser', currentUser)
    }
  }, [currentUser])

  useEffect(() => {
    if (currentRole) {
      localStorage.setItem('expenseAppRole', currentRole)
    }
  }, [currentRole])

  const addExpense = async (imageUrl: string, fileName?: string) => {
    const payload = {
      description,
      code: expenseCode,
      amount: parseFloat(amount) || 0,
      imageUrl,
      fileName,
      userName: currentUser || 'Unknown'
    }

    try {
      const response = await fetch(`${apiBase}/CreateExpense`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-name': currentUser,
          'x-user-role': currentRole
        },
        body: JSON.stringify(payload)
      })

      if (!response.ok) {
        throw new Error('Failed to save expense')
      }

      const saved = await response.json()

      // The function returns the inserted row; map it to our type
      const entry: ExpenseEntry = {
        id: saved.Id ?? saved.id ?? crypto.randomUUID(),
        date: saved.CreatedAt ?? saved.date ?? new Date().toISOString(),
        createdBy: saved.CreatedBy ?? saved.createdBy ?? currentUser,
        status: saved.Status ?? saved.status ?? 'Pending',
        approvedBy: saved.ApprovedBy ?? saved.approvedBy,
        approvedAt: saved.ApprovedAt ?? saved.approvedAt,
        description: saved.Description ?? payload.description,
        code: saved.Code ?? payload.code,
        amount: Number(saved.Amount ?? payload.amount),
        imageUrl: saved.ImageUrl ?? payload.imageUrl,
        fileName: saved.FileName ?? payload.fileName
      }

      setExpenses((current) => [entry, ...current])
      return entry
    } catch (error) {
      console.warn('Unable to save to backend, falling back to local data', error)
      setApiError('Unable to reach backend; saving locally. Check the Functions host and SQL connection.')

      const entry: ExpenseEntry = {
        id: crypto.randomUUID(),
        date: new Date().toISOString(),
        createdBy: currentUser,
        status: 'Pending',
        description,
        code: expenseCode,
        amount: parseFloat(amount) || 0,
        imageUrl,
        fileName
      }

      setExpenses((current) => [entry, ...current])
      return entry
    }
  }

  const updateExpense = async (id: string) => {
    try {
      const response = await fetch(`${apiBase}/UpdateExpense`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-user-name': currentUser,
          'x-user-role': currentRole
        },
        body: JSON.stringify({
          id,
          description,
          code: expenseCode,
          amount: parseFloat(amount) || 0
        })
      })

      if (!response.ok) {
        throw new Error('Failed to update expense')
      }

      const updated = await response.json()
      setExpenses((current) =>
        current.map((expense) => (expense.id === id ? { ...expense, ...updated } : expense))
      )
      return updated
    } catch (error) {
      console.warn('Unable to update expense', error)
      setApiError('Unable to update expense on backend; check your Functions host and SQL connection.')
  }

  const deleteExpense = async (id: string) => {
    try {
      const response = await fetch(`${apiBase}/DeleteExpense?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: {
          'x-user-name': currentUser,
          'x-user-role': currentRole
        }
      })
      if (!response.ok) {
        throw new Error('Failed to delete expense')
      }
      setExpenses((current) => current.filter((expense) => expense.id !== id))
    } catch (error) {
      console.warn('Unable to delete expense', error)
      setApiError('Unable to delete expense on backend; check your Functions host and SQL connection.')
  }

  const approveExpense = async (id: string) => {
    try {
      const response = await fetch(`${apiBase}/ApproveExpense`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-name': currentUser,
          'x-user-role': currentRole
        },
        body: JSON.stringify({ id, approvedBy: currentUser || 'Unknown' })
      })
      if (!response.ok) {
        throw new Error('Failed to approve expense')
      }
      const approved = await response.json()
      setExpenses((current) =>
        current.map((expense) => (expense.id === id ? { ...expense, ...approved } : expense))
      )
    } catch (error) {
      console.warn('Unable to approve expense', error)
      setApiError('Unable to approve expense; check your Functions host, SQL connection, and role settings.')
  }

  const exportCsv = async () => {
    try {
      const params = new URLSearchParams()
      if (filterCategory) params.set('category', filterCategory)
      if (filterStatus) params.set('status', filterStatus)
      if (filterStartDate) params.set('startDate', filterStartDate)
      if (filterEndDate) params.set('endDate', filterEndDate)
      if (filterMinAmount) params.set('minAmount', filterMinAmount)
      if (filterMaxAmount) params.set('maxAmount', filterMaxAmount)

      const response = await fetch(`${apiBase}/ExportExpenses?${params.toString()}`, {
        headers: {
          'x-user-name': currentUser,
          'x-user-role': currentRole
        }
      })

      if (!response.ok) {
        throw new Error('Failed to export CSV')
      }

      const blob = await response.blob()
      const fileName = `expenses-${new Date().toISOString().slice(0, 10)}.csv`
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = fileName
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
    } catch (error) {
      console.warn('Unable to export CSV', error)
      alert('Unable to export expenses as CSV')
    }
  }

  const startEdit = (expense: ExpenseEntry) => {
    setEditingId(expense.id)
    setDescription(expense.description)
    setExpenseCode(expense.code)
    setAmount(String(expense.amount))
  }

  const cancelEdit = () => {
    setEditingId(null)
    setDescription('')
    setExpenseCode('')
    setAmount('')
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()

    if (!selectedFile && !capturedImage) {
      alert('Please upload a file or capture an image of the receipt.')
      return
    }

    if (!description.trim()) {
      alert('Please enter a description for the expense.')
      return
    }

    if (!expenseCode) {
      alert('Please select an expense code.')
      return
    }

    const amountValue = parseFloat(amount)
    if (!amount || isNaN(amountValue) || amountValue <= 0) {
      alert('Please enter a valid amount greater than 0.')
      return
    }

    let imageUrl = capturedImage
    let fileName: string | undefined

    if (selectedFile) {
      imageUrl = await readFileAsDataUrl(selectedFile)
      fileName = selectedFile.name
    }

    if (!imageUrl) {
      alert('Unable to create a preview for this expense. Please try another file.')
      return
    }

    setIsSaving(true)

    try {
      if (editingId) {
        await updateExpense(editingId)
        setEditingId(null)
      } else {
        await addExpense(imageUrl, fileName)
      }

      alert('Expense saved successfully!')
    } finally {
      setIsSaving(false)
    }

    setSelectedFile(null)
    setCapturedImage(null)
    setDescription('')
    setExpenseCode('')
    setAmount('')
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <div className="brand-badge">E</div>
          <div>
            <h1>Expenseify</h1>
            <p>Capture receipts fast and keep your spending organized.</p>
          </div>
        </div>
        {apiError && (
          <div className="api-error">
            <strong>Backend error:</strong> {apiError}
          </div>
        )}

        <div className="user-input">
          <label htmlFor="userName">User</label>
          <input
            id="userName"
            value={currentUser}
            onChange={(e) => setCurrentUser(e.target.value)}
            placeholder="Your name"
          />
          <label htmlFor="userRole">Role</label>
          <select
            id="userRole"
            value={currentRole}
            onChange={(e) => setCurrentRole(e.target.value as 'Employee' | 'Manager')}
          >
            <option value="Employee">Employee</option>
            <option value="Manager">Manager</option>
          </select>
        </div>

        <div className="stats">
          <div className="stat">
            <div className="stat-value">{expenses.length}</div>
            <div className="stat-label">Receipts added</div>
          </div>
          <div className="stat">
            <div className="stat-value">
              {new Set(expenses.map((entry) => entry.code)).size}
            </div>
            <div className="stat-label">Categories used</div>
          </div>
          <div className="stat">
            <div className="stat-value">
              ${expenses.reduce((sum, entry) => sum + entry.amount, 0).toFixed(2)}
            </div>
            <div className="stat-label">Total spent</div>
          </div>
        </div>
      </header>

      <main className="layout">
        <section className="panel intro">
          <div className="intro-content">
            <h2>Quick expense capture</h2>
            <p>
              Snap a photo or upload a receipt, add a short description, and choose
              the category. It’s fast, mobile-friendly, and built for busy teams.
            </p>
            <ul className="features">
              <li>📸 Camera & file upload support</li>
              <li>🧾 Auto-preview receipt images</li>
              <li>📍 Categorize expenses instantly</li>
            </ul>
          </div>
          <div className="hero-illustration" aria-hidden="true">
            <div className="hero-card">
              <div className="hero-card__header">
                <span className="hero-chip">Receipt</span>
                <span className="hero-chip hero-chip--accent">Paid</span>
              </div>
              <div className="hero-card__body">
                <div className="hero-card__line">
                  <span>Title</span>
                  <span className="hero-card__value">Office supplies</span>
                </div>
                <div className="hero-card__line">
                  <span>Date</span>
                  <span className="hero-card__value">Mar 12, 2026</span>
                </div>
                <div className="hero-card__line">
                  <span>Amount</span>
                  <span className="hero-card__value">$42.90</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="panel form">
          <div className="form-card">
            <h2>Add an expense</h2>
            <form onSubmit={handleSubmit} className="expense-form">
              <div className="form-row">
                <label htmlFor="receipt">Receipt</label>
                <div className="file-upload-section">
                  <input
                    type="file"
                    id="receipt"
                    ref={fileInputRef}
                    accept="image/*"
                    onChange={handleFileSelect}
                    style={{ display: 'none' }}
                  />
                  <button
                    type="button"
                    className="upload-btn"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    📁 Upload
                  </button>
                  <button
                    type="button"
                    className="camera-btn"
                    onClick={openCamera}
                  >
                    📷 Camera
                  </button>
                </div>
                <div className="receipt-preview">
                  {selectedFile && (
                    <div className="file-preview">
                      <div className="file-name">{selectedFile.name}</div>
                      <img
                        src={URL.createObjectURL(selectedFile)}
                        alt="Receipt preview"
                      />
                    </div>
                  )}
                  {capturedImage && (
                    <div className="file-preview">
                      <div className="file-name">Captured photo</div>
                      <img src={capturedImage} alt="Captured receipt" />
                    </div>
                  )}
                </div>
              </div>

              <div className="form-row">
                <label htmlFor="description">Description</label>
                <textarea
                  id="description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Add a short explanation"
                  rows={3}
                  required
                />
              </div>

              <div className="form-row">
                <label htmlFor="amount">Amount ($)</label>
                <input
                  type="number"
                  id="amount"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  step="0.01"
                  min="0"
                  required
                />
              </div>

              <div className="form-row">
                <label htmlFor="expenseCode">Category</label>
                <select
                  id="expenseCode"
                  value={expenseCode}
                  onChange={(e) => setExpenseCode(e.target.value)}
                  required
                >
                  <option value="">Choose a category...</option>
                  {expenseCodes.map((code) => (
                    <option key={code.value} value={code.value}>
                      {code.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-row form-row--actions">
                <button type="submit" className="submit-btn" disabled={isSaving}>
                  {editingId ? 'Update expense' : 'Submit expense'}
                </button>
                {editingId && (
                  <button type="button" className="submit-btn" onClick={cancelEdit}>
                    Cancel
                  </button>
                )}
              </div>
            </form>

            {expenses.length > 0 && (
              <div className="expense-history">
                <h3>Submitted expenses</h3>
                {isLoading && <div className="loading">Loading…</div>}
                <div className="expense-filters">
                  <div className="filter-row">
                    <label>
                      Category
                      <select
                        value={filterCategory}
                        onChange={(e) => setFilterCategory(e.target.value)}
                      >
                        <option value="">All</option>
                        {expenseCodes.map((code) => (
                          <option key={code.value} value={code.value}>
                            {code.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Status
                      <select
                        value={filterStatus}
                        onChange={(e) => setFilterStatus(e.target.value)}
                      >
                        <option value="">All</option>
                        <option value="Pending">Pending</option>
                        <option value="Approved">Approved</option>
                      </select>
                    </label>
                    <label>
                      Min
                      <input
                        type="number"
                        placeholder="0"
                        value={filterMinAmount}
                        onChange={(e) => setFilterMinAmount(e.target.value)}
                      />
                    </label>
                    <label>
                      Max
                      <input
                        type="number"
                        placeholder="0"
                        value={filterMaxAmount}
                        onChange={(e) => setFilterMaxAmount(e.target.value)}
                      />
                    </label>
                    <label>
                      From
                      <input
                        type="date"
                        value={filterStartDate}
                        onChange={(e) => setFilterStartDate(e.target.value)}
                      />
                    </label>
                    <label>
                      To
                      <input
                        type="date"
                        value={filterEndDate}
                        onChange={(e) => setFilterEndDate(e.target.value)}
                      />
                    </label>
                    <button
                      type="button"
                      className="filter-btn"
                      onClick={() => setPage(1)}
                    >
                      Apply
                    </button>
                    <button
                      type="button"
                      className="filter-btn"
                      onClick={exportCsv}
                    >
                      Export CSV
                    </button>
                  </div>
                </div>
                <div className="expense-grid">
                  {expenses.map((entry) => (
                    <article key={entry.id} className="expense-card">
                      <div className="expense-card__header">
                        <div className="expense-header-left">
                          <div className="expense-code">{entry.code.replace(/_/g, ' ')}</div>
                          <div className={`expense-status expense-status--${(entry.status || 'pending').toLowerCase()}`}>
                            {entry.status || 'Pending'}
                          </div>
                        </div>
                        <div className="expense-date">
                          {new Date(entry.date).toLocaleDateString()}
                        </div>
                      </div>
                      <div className="expense-card__body">
                        <div className="expense-thumb">
                          <img src={entry.imageUrl} alt={entry.description} />
                        </div>
                        <div className="expense-meta">
                          <div className="expense-desc">{entry.description}</div>
                          <div className="expense-amount">${entry.amount.toFixed(2)}</div>
                          {entry.fileName && (
                            <div className="expense-file">{entry.fileName}</div>
                          )}
                        </div>
                      </div>
                      <div className="expense-card__footer">
                        <div className="expense-users">
                          <span>Created by: {entry.createdBy || 'Unknown'}</span>
                          {entry.approvedBy && (
                            <span>Approved by: {entry.approvedBy}</span>
                          )}
                        </div>
                        <div className="expense-actions">
                          <button type="button" onClick={() => startEdit(entry)}>
                            Edit
                          </button>
                          <button type="button" onClick={() => deleteExpense(entry.id)}>
                            Delete
                          </button>
                          {entry.status !== 'Approved' && currentRole === 'Manager' && (
                            <button type="button" onClick={() => approveExpense(entry.id)}>
                              Approve
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>

                <div className="pagination">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(p - 1, 1))}
                  >
                    Previous
                  </button>
                  <span className="pagination-info">Page {page}</span>
                  <button type="button" onClick={() => setPage((p) => p + 1)}>
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      </main>

      {isCameraOpen && (
        <div className="camera-modal">
          <div className="camera-container">
            <video ref={videoRef} autoPlay playsInline />
            <canvas ref={canvasRef} style={{ display: 'none' }} />
            <div className="camera-controls">
              <button onClick={captureImage}>📸 Capture</button>
              <button onClick={closeCamera}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
