import { useContext } from 'react';
import { UiContext } from '../context/contexts';

export function useUi() {
  return useContext(UiContext);
}
