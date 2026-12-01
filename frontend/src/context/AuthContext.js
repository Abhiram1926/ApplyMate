import { createContext } from 'react'

// Carries { user, status, login, register, logout, setUser }. status: 'loading' | 'authenticated' | 'anonymous'
export const AuthContext = createContext(null)
