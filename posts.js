"use strict";
const AWS = require("aws-sdk");
const { v4: uuidv4 } = require("uuid");

const dynamodb = new AWS.DynamoDB.DocumentClient({
  region: process.env.AWS_REGION || "us-east-1",
});

module.exports.createPost = async (event) => {
  try {
    const body = JSON.parse(event.body);

    if (!body.title || !body.content || !body.userId) {
      return {
        statusCode: 400,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: "title, content and userId are required fields",
        }),
      };
    }

    // Verify user exists
    const user = await dynamodb
      .get({
        TableName: process.env.DYNAMODB_USERS_TABLE,
        Key: { userId: body.userId },
      })
      .promise();

    if (!user.Item) {
      return {
        statusCode: 404,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "User not found" }),
      };
    }

    const postId = uuidv4();
    const post = {
      postId,
      title: body.title,
      content: body.content,
      userId: body.userId,
      createdAt: new Date().toISOString(),
    };

    // Create post
    await dynamodb
      .put({
        TableName: process.env.DYNAMODB_POSTS_TABLE,
        Item: post,
      })
      .promise();

    // Create user-post relationship
    await dynamodb
      .put({
        TableName: process.env.DYNAMODB_USER_POSTS_TABLE,
        Item: {
          userId: body.userId,
          postId,
          assignedAt: new Date().toISOString(),
        },
      })
      .promise();

    return {
      statusCode: 201,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(post),
    };
  } catch (error) {
    console.error("Error:", error);
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Internal server error" }),
    };
  }
};

module.exports.getPosts = async (event) => {
  try {
    // Check if userId is provided as a query parameter
    const userId = event.queryStringParameters?.userId;

    let result;
    if (userId) {
      // First get all post IDs for this user from user-posts table
      const userPosts = await dynamodb
        .query({
          TableName: process.env.DYNAMODB_USER_POSTS_TABLE,
          KeyConditionExpression: "userId = :userId",
          ExpressionAttributeValues: {
            ":userId": userId,
          },
        })
        .promise();

      // Then get the actual post details for each post ID
      if (userPosts.Items.length > 0) {
        const posts = await Promise.all(
          userPosts.Items.map((up) =>
            dynamodb
              .get({
                TableName: process.env.DYNAMODB_POSTS_TABLE,
                Key: { postId: up.postId },
              })
              .promise()
          )
        );
        result = { Items: posts.map((p) => p.Item).filter(Boolean) };
      } else {
        result = { Items: [] };
      }
    } else {
      // If no userId provided, return all posts
      result = await dynamodb
        .scan({
          TableName: process.env.DYNAMODB_POSTS_TABLE,
        })
        .promise();
    }

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(result.Items),
    };
  } catch (error) {
    console.error("Error:", error);
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Internal server error" }),
    };
  }
};

module.exports.getPostById = async (event) => {
  try {
    const { id } = event.pathParameters;

    const result = await dynamodb
      .get({
        TableName: process.env.DYNAMODB_POSTS_TABLE,
        Key: { postId: id },
      })
      .promise();

    if (!result.Item) {
      return {
        statusCode: 404,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Post not found" }),
      };
    }

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(result.Item),
    };
  } catch (error) {
    console.error("Error:", error);
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Internal server error" }),
    };
  }
};

module.exports.assignPostToUser = async (event) => {
  try {
    const { userId, postId } = event.pathParameters;

    // Verify user exists
    const user = await dynamodb
      .get({
        TableName: process.env.DYNAMODB_USERS_TABLE,
        Key: { userId },
      })
      .promise();

    if (!user.Item) {
      return {
        statusCode: 404,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "User not found" }),
      };
    }

    // Verify post exists
    const post = await dynamodb
      .get({
        TableName: process.env.DYNAMODB_POSTS_TABLE,
        Key: { postId },
      })
      .promise();

    if (!post.Item) {
      return {
        statusCode: 404,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Post not found" }),
      };
    }

    // Create the many-to-many relationship
    await dynamodb
      .put({
        TableName: process.env.DYNAMODB_USER_POSTS_TABLE,
        Item: {
          userId,
          postId,
          assignedAt: new Date().toISOString(),
        },
      })
      .promise();

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "Post assigned to user successfully",
        userId,
        postId,
      }),
    };
  } catch (error) {
    console.error("Error:", error);
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Internal server error" }),
    };
  }
};

module.exports.createComment = async (event) => {
  try {
    const { postId } = event.pathParameters;
    const body = JSON.parse(event.body);

    if (!body.content || !body.userId) {
      return {
        statusCode: 400,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: "content and userId are required fields",
        }),
      };
    }

    // Verify post exists
    const post = await dynamodb
      .get({
        TableName: process.env.DYNAMODB_POSTS_TABLE,
        Key: { postId },
      })
      .promise();

    if (!post.Item) {
      return {
        statusCode: 404,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Post not found" }),
      };
    }

    // Verify user exists
    const user = await dynamodb
      .get({
        TableName: process.env.DYNAMODB_USERS_TABLE,
        Key: { userId: body.userId },
      })
      .promise();

    if (!user.Item) {
      return {
        statusCode: 404,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "User not found" }),
      };
    }

    const commentId = uuidv4();
    const comment = {
      commentId,
      postId,
      userId: body.userId,
      content: body.content,
      userName: user.Item.name,
      createdAt: new Date().toISOString(),
    };

    await dynamodb
      .put({
        TableName: process.env.DYNAMODB_COMMENTS_TABLE,
        Item: comment,
      })
      .promise();

    return {
      statusCode: 201,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(comment),
    };
  } catch (error) {
    console.error("Error:", error);
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Internal server error" }),
    };
  }
};

module.exports.getComments = async (event) => {
  try {
    const { postId } = event.pathParameters;

    // Verify post exists
    const post = await dynamodb
      .get({
        TableName: process.env.DYNAMODB_POSTS_TABLE,
        Key: { postId },
      })
      .promise();

    if (!post.Item) {
      return {
        statusCode: 404,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Post not found" }),
      };
    }

    // Get all comments for the post
    const result = await dynamodb
      .query({
        TableName: process.env.DYNAMODB_COMMENTS_TABLE,
        KeyConditionExpression: "postId = :postId",
        ExpressionAttributeValues: {
          ":postId": postId,
        },
      })
      .promise();

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(result.Items),
    };
  } catch (error) {
    console.error("Error:", error);
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Internal server error" }),
    };
  }
};
