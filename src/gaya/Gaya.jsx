import { useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { aturGaya } from './kaca';
import './kaca.css';

// Menyalakan gaya "kaca" di halaman staf dan mematikannya di halaman publik.
const Gaya = () => {
  const { pathname } = useLocation();
  useLayoutEffect(() => { aturGaya(pathname); }, [pathname]);
  return null;
};

export default Gaya;
