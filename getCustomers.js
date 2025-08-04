'use strict'
const AWS = require('aws-sdk')

// Initialize DynamoDB client with explicit region outside the handler
const dynamodb = new AWS.DynamoDB.DocumentClient({
  region: process.env.AWS_REGION || 'us-east-1',
  maxRetries: 3,
  httpOptions: {
    timeout: 5000
  }
})

module.exports.getCustomers = async (event) => {
  console.log('Received event:', JSON.stringify(event, null, 2))

  try {
    const scanParams = {
      TableName: process.env.DYNAMODB_CUSTOMER_TABLE
    }

    const result = await dynamodb.scan(scanParams).promise()

    if (result.Count === 0) {
      return {
        statusCode: 404,
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message: 'No customers found'
        })
      }
    }

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        total: result.Count,
        items: result.Items.map((customer) => ({
          name: customer.primary_key,
          email: customer.email
        }))
      })
    }
  } catch (error) {
    console.error('Error:', error)
    return {
      statusCode: 500,
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        message: 'Internal server error',
        error: error.message
      })
    }
  }
}