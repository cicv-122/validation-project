# apps/certification/api/staff_callback_views.py
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions
from rest_framework.authentication import TokenAuthentication
from django.db.models import Q
from django.utils import timezone
from django.shortcuts import get_object_or_404

from apps.certification.models import CallbackRequest
from apps.certification.selectors import get_or_create_staff_for_user


def _serialize_callback(cb: CallbackRequest) -> dict:
    assigned_name = ''
    if cb.assigned_to:
        staff_profile = getattr(cb.assigned_to, 'staff_profile', None)
        assigned_name = (
            staff_profile.full_name
            if staff_profile and staff_profile.full_name
            else cb.assigned_to.get_full_name() or cb.assigned_to.username
        )

    return {
        'id': cb.id,
        'name': cb.name,
        'phone': cb.phone,
        'profession': cb.profession or '',
        'status': cb.status,
        'status_display': cb.get_status_display(),
        'assigned_to_id': cb.assigned_to_id,
        'assigned_to_name': assigned_name,
        'contacted_at': cb.contacted_at.isoformat() if cb.contacted_at else None,
        'manager_note': cb.manager_note or '',
        'utm_source': cb.utm_source or '',
        'created_at': cb.created_at.isoformat() if cb.created_at else None,
        'updated_at': cb.updated_at.isoformat() if cb.updated_at else None,
    }


class StaffCallbacksListView(APIView):
    """
    GET /api/v1/certification/staff/callbacks/?status=new&q=
    Список заявок на консультацию для кабинета сотрудника.
    """
    authentication_classes = [TokenAuthentication]
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        get_or_create_staff_for_user(request.user)

        status_filter = request.query_params.get('status', '').strip()
        q = request.query_params.get('q', '').strip()

        base_qs = CallbackRequest.objects.select_related('assigned_to', 'assigned_to__staff_profile').all()

        counts = {
            'total': base_qs.count(),
            'new': base_qs.filter(status='new').count(),
            'in_progress': base_qs.filter(status='in_progress').count(),
            'completed': base_qs.filter(status='completed').count(),
            'rejected': base_qs.filter(status='rejected').count(),
        }

        qs = base_qs
        if status_filter and status_filter in ('new', 'in_progress', 'completed', 'rejected'):
            qs = qs.filter(status=status_filter)

        if q:
            qs = qs.filter(
                Q(name__icontains=q) |
                Q(phone__icontains=q) |
                Q(profession__icontains=q) |
                Q(manager_note__icontains=q)
            )

        results = [_serialize_callback(cb) for cb in qs[:200]]
        return Response({
            'counts': counts,
            'results': results,
        })


class StaffCallbackUpdateView(APIView):
    """
    PATCH /api/v1/certification/staff/callbacks/<int:pk>/
    Обновление статуса и заметки менеджера по заявке на консультацию.
    """
    authentication_classes = [TokenAuthentication]
    permission_classes = [permissions.IsAuthenticated]

    def patch(self, request, pk):
        staff = get_or_create_staff_for_user(request.user)
        cb = get_object_or_404(CallbackRequest.objects.select_related('assigned_to'), pk=pk)

        new_status = request.data.get('status')
        manager_note = request.data.get('manager_note')
        updated_fields = ['updated_at']

        if new_status is not None:
            valid_statuses = {choice[0] for choice in CallbackRequest.STATUS_CHOICES}
            if new_status not in valid_statuses:
                return Response({'detail': 'Некорректный статус.'}, status=status.HTTP_400_BAD_REQUEST)

            cb.status = new_status
            updated_fields.append('status')

            if new_status == 'new':
                # Сбрасываем ответственного при возврате в новые
                if request.user.is_superuser or staff.role == 'supervisor' or cb.assigned_to_id == request.user.id:
                    cb.assigned_to = None
                    updated_fields.append('assigned_to')
            elif new_status == 'in_progress':
                if not cb.assigned_to_id:
                    cb.assigned_to = request.user
                    updated_fields.append('assigned_to')
                if not cb.contacted_at:
                    cb.contacted_at = timezone.now()
                    updated_fields.append('contacted_at')
            elif new_status in ('completed', 'rejected'):
                if not cb.assigned_to_id:
                    cb.assigned_to = request.user
                    updated_fields.append('assigned_to')
                if not cb.contacted_at:
                    cb.contacted_at = timezone.now()
                    updated_fields.append('contacted_at')

        if manager_note is not None:
            cb.manager_note = str(manager_note).strip()
            updated_fields.append('manager_note')

        cb.save(update_fields=list(dict.fromkeys(updated_fields)))
        return Response(_serialize_callback(cb))
