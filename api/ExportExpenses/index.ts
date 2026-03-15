import { AzureFunction, Context } from '@azure/functions'
import sql from 'mssql'

const config = {
  connectionString: process.env.SQL_CONNECTION_STRING,
  options: {
    encrypt: true,
    trustServerCertificate: false
  }
}

const escapeCsv = (value: any) => {
  if (value === null || value === undefined) return ''
  const str = String(value)
  // Escape quotes and wrap in quotes when needed
  const needsQuotes = /[",\n\r]/.test(str)
  const escaped = str.replace(/"/g, '""')
  return needsQuotes ? `"${escaped}"` : escaped
}

const exportExpenses: AzureFunction = async (context: Context) => {
  context.log('ExportExpenses called')

  const query = context.req.query || {}
  const category = (query.category as string) || ''
  const status = (query.status as string) || ''
  const startDate = (query.startDate as string) || ''
  const endDate = (query.endDate as string) || ''
  const minAmount = query.minAmount ? parseFloat(query.minAmount as string) : undefined
  const maxAmount = query.maxAmount ? parseFloat(query.maxAmount as string) : undefined

  try {
    const pool = await sql.connect(config)
    const request = pool.request()

    const whereClauses: string[] = []

    if (category) {
      whereClauses.push('Code = @category')
      request.input('category', sql.NVarChar(100), category)
    }

    if (status) {
      whereClauses.push('Status = @status')
      request.input('status', sql.NVarChar(50), status)
    }

    if (startDate) {
      whereClauses.push('CreatedAt >= @startDate')
      request.input('startDate', sql.DateTime2, new Date(startDate))
    }

    if (endDate) {
      whereClauses.push('CreatedAt <= @endDate')
      request.input('endDate', sql.DateTime2, new Date(endDate))
    }

    if (typeof minAmount === 'number' && !Number.isNaN(minAmount)) {
      whereClauses.push('Amount >= @minAmount')
      request.input('minAmount', sql.Decimal(18, 2), minAmount)
    }

    if (typeof maxAmount === 'number' && !Number.isNaN(maxAmount)) {
      whereClauses.push('Amount <= @maxAmount')
      request.input('maxAmount', sql.Decimal(18, 2), maxAmount)
    }

    const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : ''

    const result = await request.query(`
      SELECT Id, CreatedAt, CreatedBy, Status, ApprovedBy, ApprovedAt, Description, Code, Amount, ImageUrl, FileName
      FROM Expenses
      ${whereSql}
      ORDER BY CreatedAt DESC
    `)

    const rows = result.recordset as any[]
    const header = [
      'Id',
      'CreatedAt',
      'CreatedBy',
      'Status',
      'ApprovedBy',
      'ApprovedAt',
      'Description',
      'Code',
      'Amount',
      'ImageUrl',
      'FileName'
    ]

    const csvLines = [header.join(',')]
    rows.forEach((row) => {
      const line = [
        row.Id,
        row.CreatedAt ? new Date(row.CreatedAt).toISOString() : '',
        row.CreatedBy,
        row.Status,
        row.ApprovedBy,
        row.ApprovedAt ? new Date(row.ApprovedAt).toISOString() : '',
        row.Description,
        row.Code,
        row.Amount,
        row.ImageUrl,
        row.FileName
      ].map(escapeCsv)
      csvLines.push(line.join(','))
    })

    context.res = {
      status: 200,
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': 'attachment; filename="expenses.csv"'
      },
      body: csvLines.join('\r\n')
    }
  } catch (error) {
    context.log.error('Error exporting expenses', error)
    context.res = {
      status: 500,
      body: { error: 'Failed to export expenses' }
    }
  } finally {
    try {
      await sql.close()
    } catch {
      // ignore
    }
  }
}

export default exportExpenses
