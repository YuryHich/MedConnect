'use strict';
const { Model } = require('sequelize');

const DEFAULT_SCHEDULE = Object.freeze({
  mon: { from: '09:00', to: '17:00' },
  tue: { from: '09:00', to: '17:00' },
  wed: { from: '09:00', to: '17:00' },
  thu: { from: '09:00', to: '17:00' },
  fri: { from: '09:00', to: '17:00' },
  sat: null,
  sun: null,
});

// DECIMAL из PostgreSQL приходит строкой, клиенту отдаётся число
const decimalGetter = (field) => function get() {
  const raw = this.getDataValue(field);
  return raw === null || raw === undefined ? raw : Number(raw);
};

module.exports = (sequelize, DataTypes) => {
  class Doctor extends Model {
    static associate(models) {
      Doctor.hasMany(models.Consultation, { foreignKey: 'doctorId', as: 'consultations', onDelete: 'CASCADE' });
      Doctor.belongsTo(models.User, { foreignKey: 'userId', as: 'account' });
    }
  }

  Doctor.init(
    {
      fullName: { type: DataTypes.STRING, allowNull: false, validate: { notEmpty: true } },
      specialty: { type: DataTypes.STRING, allowNull: false, validate: { notEmpty: true } },
      experienceYears: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, validate: { min: 0 } },
      pricePerHour: {
        type: DataTypes.DECIMAL(10, 2),
        allowNull: false,
        defaultValue: 0,
        validate: { min: 0 },
        get: decimalGetter('pricePerHour'),
      },
      rating: {
        type: DataTypes.DECIMAL(3, 2),
        allowNull: false,
        defaultValue: 0,
        validate: { min: 0, max: 5 },
        get: decimalGetter('rating'),
      },
      userId: { type: DataTypes.INTEGER, allowNull: true, unique: true },
      about: { type: DataTypes.TEXT, allowNull: false, defaultValue: '' },
      city: { type: DataTypes.STRING(60), allowNull: true },
      schedule: { type: DataTypes.JSONB, allowNull: false, defaultValue: DEFAULT_SCHEDULE },
      isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      reviewsCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      revision: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    },
    { sequelize, modelName: 'Doctor' }
  );

  Doctor.DEFAULT_SCHEDULE = DEFAULT_SCHEDULE;

  return Doctor;
};
