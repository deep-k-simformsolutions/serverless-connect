'use strict'
const AWS = require('aws-sdk')

// Initialize DynamoDB client outside the handler for connection reuse
const dynamoDb = new AWS.DynamoDB.DocumentClient({
  maxRetries: 3,
  httpOptions: {
    timeout: 5000
  }
})

module.exports.createCustomer = async (event) => {
  try {
    if (!event.body) {
      return {
        statusCode: 400,
        body: JSON.stringify({ message: 'No body provided' }),
        headers: {
          'Content-Type': 'application/json'
        }
      }
    }

    let body
    try {
      body = JSON.parse(event.body)
    } catch (e) {
      return {
        statusCode: 400,
        body: JSON.stringify({ message: 'Invalid JSON' }),
        headers: {
          'Content-Type': 'application/json'
        }
      }
    }

    if (!body.name || !body.email) {
      return {
        statusCode: 400,
        body: JSON.stringify({ message: 'name and email are required fields' }),
        headers: {
          'Content-Type': 'application/json'
        }
      }
    }

    const putParams = {
      TableName: process.env.DYNAMODB_CUSTOMER_TABLE,
      Item: {
        primary_key: body.name,
        email: body.email,
        createdAt: new Date().toISOString()
      }
    }

    await dynamoDb.put(putParams).promise()

    return {
      statusCode: 201,
      body: JSON.stringify({
        message: 'Customer created successfully',
        customer: putParams.Item
      }),
      headers: {
        'Content-Type': 'application/json'
      }
    }
  } catch (error) {
    console.error('Error:', error)
    return {
      statusCode: 500,
      body: JSON.stringify({
        message: 'Internal server error'
      }),
      headers: {
        'Content-Type': 'application/json'
      }
    }
  }
}