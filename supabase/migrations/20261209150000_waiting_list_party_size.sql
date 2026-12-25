-- Jumlah orang yang mau diterapi bersamaan (mis. berdua). Pemindai waiting list hanya menawarkan
-- jam yang punya slot kosong cukup (terapis berbeda pada jam yang sama).
ALTER TABLE public.waiting_list ADD COLUMN IF NOT EXISTS party_size integer NOT NULL DEFAULT 1 CHECK (party_size BETWEEN 1 AND 6);
