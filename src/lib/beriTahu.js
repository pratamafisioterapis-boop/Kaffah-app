import { toast } from '@/components/ui/use-toast';
// Pengganti window.alert: "Gagal menyimpan: <sebab>" jadi pesan yang dirapikan.
export const beriTahu = (pesan) => { const m = /^([^:]{4,50}): ([\s\S]+)$/.exec(String(pesan)); toast({ variant: 'destructive', title: m ? m[1] : String(pesan), description: m ? m[2] : undefined }); };
