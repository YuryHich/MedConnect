'use strict';
const { Model } = require('sequelize');

const FORMATS = ['chat', 'video'];
const STATUSES = ['planned', 'completed', 'cancelled'];

module.exports = (sequelize, DataTypes) => {
  class Consultation extends Model {
    static associate(models) {
      Consultation.belongsTo(models.Doctor, { foreignKey: 'doctorId', as: 'doctor' });
      Consultation.belongsTo(models.User, { foreignKey: 'userId', as: 'patient' });
    }

    getDurationMinutes() {
      const toMinutes = (time) => {
        const [hours, minutes] = String(time).split(':').map(Number);
        return hours * 60 + minutes;
      };
      return toMinutes(this.endTime) - toMinutes(this.startTime);
    }
  }

  Consultation.init(
    {
      doctorId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: 'Doctors', key: 'id' },
      },
      patientName: { type: DataTypes.STRING, allowNull: false, validate: { notEmpty: true } },
      date: { type: DataTypes.DATEONLY, allowNull: false },
      startTime: {
        type: DataTypes.STRING,
        allowNull: false,
        validate: { is: { args: /^\d{2}:\d{2}$/, msg: 'Время начала: формат ЧЧ:ММ' } },
      },
      endTime: {
        type: DataTypes.STRING,
        allowNull: false,
        validate: { is: { args: /^\d{2}:\d{2}$/, msg: 'Время окончания: формат ЧЧ:ММ' } },
      },
      format: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'chat',
        validate: { isIn: { args: [FORMATS], msg: `Формат: ${FORMATS.join(', ')}` } },
      },
      status: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'planned',
        validate: { isIn: { args: [STATUSES], msg: `Статус: ${STATUSES.join(', ')}` } },
      },
      price: {
        type: DataTypes.DECIMAL(10, 2),
        allowNull: false,
        defaultValue: 0,
        validate: { min: 0 },
        get() {
          const raw = this.getDataValue('price');
          return raw === null || raw === undefined ? raw : Number(raw);
        },
      },
      userId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        references: { model: 'Users', key: 'id' },
      },
      revision: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    },
    {
      sequelize,
      modelName: 'Consultation',
      validate: {
        startBeforeEnd() {
          if (this.startTime && this.endTime && this.startTime >= this.endTime) {
            throw new Error('Время начала должно быть раньше времени окончания');
          }
        },
      },
    }
  );

  Consultation.FORMATS = FORMATS;
  Consultation.STATUSES = STATUSES;

  return Consultation;
};
