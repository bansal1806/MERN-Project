import { useContext } from 'react';
import { CartContext } from '../context/contexts';

export function useCart() {
  return useContext(CartContext);
}
