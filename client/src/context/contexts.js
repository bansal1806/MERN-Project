import { createContext } from 'react';

export const AuthContext = createContext(null);
export const CartContext = createContext(null);
export const UiContext = createContext(null);
export const AdminChangedContext = createContext(() => {});
