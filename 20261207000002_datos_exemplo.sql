-- Datos de exemplo do simulador (catálogos; sen alumnado)
insert into public.tipo_resultado (medida, unidade, mellor_resultado) values
  ('Distancia', 'metros',   'Maior'),
  ('Tempo',     'segundos', 'Menor'),
  ('Acertos',   'puntos',   'Maior');

insert into public.probas (nome_proba, tipo, intentos_permitidos, marca_que_conta, medida) values
  ('Salto lonxitude', 'Física',  3, 'Mellor intento', 'Distancia'),
  ('30 metros',       'Física',  2, 'Mellor intento', 'Tempo'),
  ('Exame teórico',   'Escrita', 1, 'Mellor intento', 'Acertos');

-- Baremo de exemplo: marca base para o 5 e ±0,15 por cada punto
insert into public.baremo (nome_proba, idade, sexo, nota, marca_necesaria)
select b.nome_proba, b.idade, b.sexo::public.sexo, n,
       round(b.base + (n - 5) * b.paso, 2)
from (values
  ('Salto lonxitude', 13, 'F', 2.90,  0.15), ('Salto lonxitude', 14, 'F', 3.00,  0.15),
  ('Salto lonxitude', 13, 'M', 3.10,  0.15), ('Salto lonxitude', 14, 'M', 3.20,  0.15),
  ('30 metros',       13, 'F', 5.60, -0.15), ('30 metros',       14, 'F', 5.50, -0.15),
  ('30 metros',       13, 'M', 5.35, -0.15), ('30 metros',       14, 'M', 5.25, -0.15)
) as b(nome_proba, idade, sexo, base, paso)
cross join generate_series(1, 10) as n;

insert into public.trimestres (curso_academico, numero, data_inicio, data_fin) values
  ('2026-27', 1, '2026-09-15', '2026-12-22'),
  ('2026-27', 2, '2027-01-08', '2027-03-26'),
  ('2026-27', 3, '2027-04-06', '2027-06-18');

insert into public.avaliacions (curso_academico, curso, data_avaliacion_final) values
  ('2026-27', '2º ESO', '2027-06-23');

insert into public.pertencen_a (nome_proba, curso_academico, curso, trimestre, peso_probas) values
  ('Salto lonxitude', '2026-27', '2º ESO', 1, 2),
  ('30 metros',       '2026-27', '2º ESO', 1, 1),
  ('Exame teórico',   '2026-27', '2º ESO', 1, 1);

insert into public.conten (curso_academico, curso, numero, peso_trimestre) values
  ('2026-27', '2º ESO', 1, 30),
  ('2026-27', '2º ESO', 2, 30),
  ('2026-27', '2º ESO', 3, 40);
