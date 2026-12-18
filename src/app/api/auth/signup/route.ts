import { NextResponse } from 'next/server'
import { database } from '@/lib/db-query'
import { createToken, sessionResponse } from '@/lib/auth'
import bcrypt from 'bcryptjs'

export async function POST(request: Request) {
  try {
    const { email, password, username } = await request.json()

    // Validation
    if (!email || !password || !username) {
      return NextResponse.json(
        { error: 'Email, password, and username are required' },
        { status: 400 }
      )
    }

    if (typeof email !== 'string' || typeof username !== 'string' || typeof password !== 'string' || password.length < 6) {
      return NextResponse.json(
        { error: 'Password must be at least 6 characters' },
        { status: 400 }
      )
    }



    // Check if email already exists
    const { data: existingEmail } = await database
      .table('profiles')
      .select('id')
      .eq('email', email.toLowerCase())
      .single()

    if (existingEmail) {
      return NextResponse.json(
        { error: 'An account with this email already exists' },
        { status: 409 }
      )
    }

    // Check if username already exists
    const { data: existingUsername } = await database
      .table('profiles')
      .select('id')
      .eq('username', username.toLowerCase())
      .single()

    if (existingUsername) {
      return NextResponse.json(
        { error: 'This username is already taken' },
        { status: 409 }
      )
    }

    // Hash the password
    const password_hash = await bcrypt.hash(password, 12)

    // Insert the user into profiles table
    const { data: newUser, error: insertError } = await database
      .table('profiles')
      .insert({
        email: email.toLowerCase(),
        username: username.toLowerCase(),
        display_name: username,
        password_hash,
        role: 'user',
      })
      .select('id, email, username, display_name, role')
      .single()

    if (insertError || !newUser) {
      console.error('Signup insert error:', insertError)
      return NextResponse.json(
        { error: insertError?.code === '23505' ? 'Email or username already exists' : 'Unable to create account' },
        { status: insertError?.code === '23505' ? 409 : 500 }
      )
    }

    // Create JWT token
    const token = await createToken({
      userId: newUser.id,
      email: newUser.email,
      username: newUser.username,
      role: newUser.role,
    })

    return sessionResponse({
      message: 'Account created successfully',
      token,
      user: {
        id: newUser.id,
        email: newUser.email,
        username: newUser.username,
        display_name: newUser.display_name,
        role: newUser.role,
      },
    }, token)
  } catch (err: any) {
    console.error('Signup error:', err)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
