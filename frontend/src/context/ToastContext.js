import { createContext } from 'react'

/*
  A React Context is a "broadcast channel": a Provider high in the tree puts a value on it,
  and any component below can read it with useContext, without passing props through
  every level in between ("prop drilling").

  This context carries { showToast, dismissToast }. The value is null when there is no provider.
*/
export const ToastContext = createContext(null)
