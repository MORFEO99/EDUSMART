import os, json
os.environ.setdefault('DJANGO_SETTINGS_MODULE','edusmart_config.settings')
import django
django.setup()
from django.test import Client
c = Client()
# login demo docente
resp_login = c.post('/api/auth/login/', json.dumps({'demo_role':'docente'}), content_type='application/json')
print('login status', resp_login.status_code)
cal_id = 145
resp = c.patch(f'/api/calificaciones/{cal_id}/editar/', json.dumps({'nota': 96}), content_type='application/json')
print('edit status', resp.status_code)
print('edit content', resp.content.decode())
