import { AzureFunction, Context } from '@azure/functions'
import sql from 'mssql'

const config = {
  connectionString: process.env.SQL_CONNECTION_STRING,
  options: {
    encrypt: true,
    trustServerCertificate: false
  }
}

const getExpenses: AzureFunction = async (context: Context) => {
  context.log('GetExpenses called')

  const query = context.req.query || {}
  const page = parseInt(query.page as string, 10) || 1
  const pageSize = Math.min(Math.max(parseInt(query.pageSize as string, 10) || 20, 1), 100)
  const category = (query.category as string) || ''
  const status = (query.status as string) || ''
  const startDate = (query.startDate as string) || ''
  const endDate = (query.endDate as string) || ''
  const minAmount = query.minAmount ? parseFloat(query.minAmount as string) : undefined
  const maxAmount = query.maxAmount ? parseFloat(query.maxAmount as string) : undefined

  try {
    const pool = await sql.connect(config)
    const request = pool.request()

    let whereClauses: string[] = []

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
    const offset = (page - 1) * pageSize

    const result = await request.query(`
      SELECT Id, CreatedAt, CreatedBy, Status, ApprovedBy, ApprovedAt, Description, Code, Amount, ImageUrl, FileName
      FROM Expenses
      ${whereSql}
      ORDER BY CreatedAt DESC
      OFFSET ${offset} ROWS FETCH NEXT ${pageSize} ROWS ONLY
    `)

    context.res = {
      status: 200,
      body: {
        items: result.recordset,
        page,
        pageSize
      }
    }
  } catch (error) {
    context.log.error('Error retrieving expenses', error)
    context.res = {
      status: 500,
      body: { error: 'Failed to retrieve expenses' }
    }
  } finally {
    try {
      await sql.close()
    } catch {
      // ignore
    }
  }
}

export default getExpenses
