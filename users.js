'use strict'
const AWS = require('aws-sdk')
const { v4: uuidv4 } = require('uuid')

const dynamodb = new AWS.DynamoDB.DocumentClient({
  region: process.env.AWS_REGION || 'us-east-1'
})

module.exports.createUser = async (event) => {
  try {
    const body = JSON.parse(event.body)
    
    if (!body.name || !body.email) {
      return {
        statusCode: 400,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'name and email are required fields' })
      }
    }

    const userId = uuidv4()
    const user = {
      userId,
      name: body.name,
      email: body.email,
      createdAt: new Date().toISOString()
    }

    await dynamodb.put({
      TableName: process.env.DYNAMODB_USERS_TABLE,
      Item: user
    }).promise()

    return {
      statusCode: 201,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(user)
    }
  } catch (error) {
    console.error('Error:', error)
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Internal server error' })
    }
  }
}

module.exports.getUsers = async () => {
  try {
    const result = await dynamodb.scan({
      TableName: process.env.DYNAMODB_USERS_TABLE
    }).promise()

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(result.Items)
    }
  } catch (error) {
    console.error('Error:', error)
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Internal server error' })
    }
  }
}

module.exports.getUserById = async (event) => {
  try {
    const { id } = event.pathParameters

    const result = await dynamodb.get({
      TableName: process.env.DYNAMODB_USERS_TABLE,
      Key: { userId: id }
    }).promise()

    if (!result.Item) {
      return {
        statusCode: 404,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'User not found' })
      }
    }

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(result.Item)
    }
  } catch (error) {
    console.error('Error:', error)
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Internal server error' })
    }
  }
}

module.exports.getUserPosts = async (event) => {
  try {
    const { id } = event.pathParameters

    // First verify user exists
    const user = await dynamodb.get({
      TableName: process.env.DYNAMODB_USERS_TABLE,
      Key: { userId: id }
    }).promise()

    if (!user.Item) {
      return {
        statusCode: 404,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'User not found' })
      }
    }

    // Get all post IDs for the user
    const userPosts = await dynamodb.query({
      TableName: process.env.DYNAMODB_USER_POSTS_TABLE,
      KeyConditionExpression: 'userId = :userId',
      ExpressionAttributeValues: {
        ':userId': id
      }
    }).promise()

    // Get post details for each post ID
    const posts = await Promise.all(
      userPosts.Items.map(up => 
        dynamodb.get({
          TableName: process.env.DYNAMODB_POSTS_TABLE,
          Key: { postId: up.postId }
        }).promise()
      )
    )

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(posts.map(p => p.Item))
    }
  } catch (error) {
    console.error('Error:', error)
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Internal server error' })
    }
  }
}