-- Bucket PÚBLICO só de leitura para o widget do iPhone (18/12/2026): a função push grava pendulo-pub/regime.json
-- (nota do pêndulo, faixa, variação de 1 h e os 3 módulos; só dado de mercado). Leitura sem chave em
-- /storage/v1/object/public/pendulo-pub/regime.json. Escrita só com a service key (sem política de insert/update).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pendulo-pub', 'pendulo-pub', true, 65536, array['application/json'])
on conflict (id) do nothing;
