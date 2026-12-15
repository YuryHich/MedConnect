'use strict';
const bcrypt = require('bcrypt');
const { Model } = require('sequelize');

// Ролевая модель MedConnect: все регистрируются пациентами,
// роли врача и администратора выдаёт администратор.
const ROLES = ['patient', 'doctor', 'admin'];
const SALT_ROUNDS = 10;
const SECRET_FIELDS = [
  'passwordHash', 'verifyTokenHash', 'verifyTokenExpiresAt', 'resetTokenHash', 'resetTokenExpiresAt',
];

module.exports = (sequelize, DataTypes) => {
  class User extends Model {
    static associate(models) {
      User.hasMany(models.Consultation, { foreignKey: 'userId', as: 'consultations' });
      User.hasOne(models.Doctor, { foreignKey: 'userId', as: 'doctorCard' });
    }

    comparePassword(password) {
      return bcrypt.compare(password, this.passwordHash);
    }

    toPublicJSON() {
      const card = this.doctorCard;
      return {
        id: this.id,
        email: this.email,
        fullName: this.fullName,
        role: this.role,
        emailVerified: Boolean(this.emailVerifiedAt),
        doctorId: this.role === 'doctor' && card && card.isActive ? card.id : null,
        revision: this.revision,
        createdAt: this.createdAt,
      };
    }

    static hashPassword(password) {
      return bcrypt.hash(password, SALT_ROUNDS);
    }
  }

  User.init(
    {
      email: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true,
        validate: { isEmail: { msg: 'Некорректная почта' } },
      },
      passwordHash: { type: DataTypes.STRING, allowNull: false },
      fullName: { type: DataTypes.STRING, allowNull: true },
      role: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'patient',
        validate: { isIn: { args: [ROLES], msg: `Роль: ${ROLES.join(', ')}` } },
      },
      emailVerifiedAt: { type: DataTypes.DATE, allowNull: true },
      verifyTokenHash: { type: DataTypes.STRING(64), allowNull: true },
      verifyTokenExpiresAt: { type: DataTypes.DATE, allowNull: true },
      verifySentAt: { type: DataTypes.DATE, allowNull: true },
      resetTokenHash: { type: DataTypes.STRING(64), allowNull: true },
      resetTokenExpiresAt: { type: DataTypes.DATE, allowNull: true },
      resetSentAt: { type: DataTypes.DATE, allowNull: true },
      tokenVersion: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      revision: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    },
    {
      sequelize,
      modelName: 'User',
      defaultScope: { attributes: { exclude: SECRET_FIELDS } },
      scopes: { withSecrets: { attributes: {} } },
    }
  );

  User.ROLES = ROLES;

  return User;
};
