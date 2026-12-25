import React from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

const inisial = (nama) => (nama || '?').split(',')[0].trim().split(/\s+/).slice(0, 2).map((k) => k[0]).join('').toUpperCase();

// Foto orang (terapis/admin). Bila belum ada foto atau gagal dimuat, tampil inisial namanya.
const AvatarOrang = ({ nama, foto, className, fallbackClassName }) => (
  <Avatar className={cn('h-10 w-10', className)}>
    {foto && <AvatarImage src={foto} alt="" className="object-cover object-top" />}
    <AvatarFallback className={cn('bg-app-soft text-app-accent text-xs font-bold', fallbackClassName)}>{inisial(nama)}</AvatarFallback>
  </Avatar>
);

export default AvatarOrang;
