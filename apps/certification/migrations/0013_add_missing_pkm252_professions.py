from django.db import migrations


def add_missing_professions(apps, schema_editor):
    Profession = apps.get_model('certification', 'Profession')
    items = [
        {
            'okz_code': '8290',
            'name_ru': 'Оператор заправочных станций',
            'name_ky': 'Май куюучу бекеттин оператору',
            'section': 'Глава 2. Наземный транспорт',
            'qual_level_min': 2,
            'qual_level_max': 4,
            'code': '8290-74',
            'is_active': True,
        },
        {
            'okz_code': '3511 3512',
            'name_ru': 'Оператор службы компьютерной поддержки',
            'name_ky': 'Компьютерди тейлөө кызматынын оператору',
            'section': 'Раздел XVII. Информационно-коммуникационные технологии (ИКТ)',
            'qual_level_min': 2,
            'qual_level_max': 4,
            'code': '3511 3512-145',
            'is_active': True,
        },
    ]
    for item in items:
        Profession.objects.get_or_create(
            okz_code=item['okz_code'],
            name_ru=item['name_ru'],
            defaults=item,
        )


def remove_missing_professions(apps, schema_editor):
    Profession = apps.get_model('certification', 'Profession')
    Profession.objects.filter(
        name_ru__in=[
            'Оператор заправочных станций',
            'Оператор службы компьютерной поддержки',
        ]
    ).delete()


class Migration(migrations.Migration):

    dependencies = [
        ('certification', '0012_certificationapplication_is_labor_migrant_and_more'),
    ]

    operations = [
        migrations.RunPython(add_missing_professions, remove_missing_professions),
    ]
