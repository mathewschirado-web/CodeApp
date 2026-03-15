import { AzureFunction, Context, HttpRequest } from '@azure/functions'
import sql from 'mssql'

export interface CreateExpenseRequest {
  description: string
  code: string
  amount: number
  imageUrl: string
  fileName?: string
  userName?: string
}

const config = {
  connectionString: process.env.SQL_CONNECTION_STRING,
  options: {
    encrypt: true,
    trustServerCertificate: false
  }
}

const createExpense: AzureFunction = async (context: Context, req: HttpRequest) => {
  context.log('CreateExpense called')

  if (!req.body) {
    context.res = {
      status: 400,
      body: { error: 'Request body is required' }
    }
    return
  }

  const { description, code, amount, imageUrl, fileName, userName } = req.body as CreateExpenseRequest
  const headerUser = (req.headers['x-user-name'] as string) || ''
  const createdBy = userName || headerUser || 'Unknown'

  if (!description || !code || typeof amount !== 'number' || amount <= 0 || !imageUrl) {
    context.res = {
      status: 400,
      body: { error: 'Missing or invalid fields. Required: description, code, amount (number > 0), imageUrl' }
    }
    return
  }

  try {
    const pool = await sql.connect(config)
    const result = await pool.request()
      .input('description', sql.NVarChar(500), description)
      .input('code', sql.NVarChar(100), code)
      .input('amount', sql.Decimal(18, 2), amount)
      .input('imageUrl', sql.NVarChar(sql.MAX), imageUrl)
      .input('fileName', sql.NVarChar(260), fileName ?? null)
      .input('createdBy', sql.NVarChar(100), createdBy ?? null)
      .input('status', sql.NVarChar(50), 'Pending')
      .query(`
        INSERT INTO Expenses (Description, Code, Amount, ImageUrl, FileName, CreatedAt, CreatedBy, Status)
        OUTPUT inserted.*
        VALUES (@description, @code, @amount, @imageUrl, @fileName, GETUTCDATE(), @createdBy, @status)
      `)

    const inserted = result.recordset[0]

    context.res = {
      status: 201,
      body: inserted
    }
  } catch (error) {
    context.log.error('Error creating expense', error)
    context.res = {
      status: 500,
      body: { error: 'Failed to create expense' }
    }
  } finally {
    try {
      await sql.close()
    } catch {
      // ignore
    }
  }
}

export default createExpense
