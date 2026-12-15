// Кто какую консультацию видит: пациент — свою запись, врач — записи к своей
// карточке, администратор — все.
function relationTo(user, consultation) {
  if (!user || !consultation) return null;
  if (user.doctorId && consultation.doctorId === user.doctorId) return 'doctor';
  if (consultation.userId === user.id) return 'patient';
  if (user.role === 'admin') return 'admin';
  return null;
}

const canAccessConsultation = (user, consultation) => relationTo(user, consultation) !== null;

module.exports = { relationTo, canAccessConsultation };
