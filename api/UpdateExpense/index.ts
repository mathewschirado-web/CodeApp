import { AzureFunction, Context, HttpRequest } from '@azure/functions'
import sql from 'mssql'

export interface UpdateExpenseRequest {
  id: string
  description?: string
  code?: string
  amount?: number
  status?: string
}

const config = {
  connectionString: process.env.SQL_CONNECTION_STRING,
  options: {
    encrypt: true,
    trustServerCertificate: false
  }
}

const updateExpense: AzureFunction = async (context: Context, req: HttpRequest) => {
  context.log('UpdateExpense called')

  if (!req.body) {
    context.res = { status: 400, body: { error: 'Request body is required' } }
    return
  }

  const { id, description, code, amount, status } = req.body as UpdateExpenseRequest
  if (!id) {
    context.res = { status: 400, body: { error: 'Missing expense id' } }
    return
  }

  const fields: string[] = []
  const request = (await sql.connect(config)).request()

  request.input('id', sql.UniqueIdentifier, id)

  if (description !== undefined) {
    fields.push('Description = @description')
    request.input('description', sql.NVarChar(500), description)
  }

  if (code !== undefined) {
    fields.push('Code = @code')
    request.input('code', sql.NVarChar(100), code)
  }

  if (amount !== undefined) {
    fields.push('Amount = @amount')
    request.input('amount', sql.Decimal(18, 2), amount)
  }

  if (status !== undefined) {
    fields.push('Status = @status')
    request.input('status', sql.NVarChar(50), status)
  }

  if (!fields.length) {
    context.res = { status: 400, body: { error: 'No fields to update' } }
    return
  }

  try {
    const result = await request.query(`
      UPDATE Expenses
      SET ${fields.join(', ')}
      WHERE Id = @id
      SELECT * FROM Expenses WHERE Id = @id
    `)

    context.res = {
      status: 200,
      body: result.recordset[0]
    }
  } catch (error) {
    context.log.error('Error updating expense', error)
    context.res = { status: 500, body: { error: 'Failed to update expense' } }
  } finally {
    try {
      await sql.close()
    } catch {
      // ignore
    }
  }
}

export default updateExpense
