-- As funcións auxiliares de RLS só as pode usar quen iniciou sesión
revoke execute on function public.meu_dni(), public.meu_expediente(), public.es_meu_alumno(text), public.meus_grupos() from public, anon;
grant execute on function public.meu_dni(), public.meu_expediente(), public.es_meu_alumno(text), public.meus_grupos() to authenticated;
