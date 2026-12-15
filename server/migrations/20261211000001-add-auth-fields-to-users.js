'use strict';

// Курсовая: подтверждение почты, сброс пароля, отзыв старых JWT и версия записи.
// В базе хранятся только SHA-256 одноразовых токенов из писем, сами JWT не хранятся.
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const add = (column, spec) => queryInterface.addColumn('Users', column, spec);
    await add('emailVerifiedAt', { type: Sequelize.DATE, allowNull: true });
    await add('verifyTokenHash', { type: Sequelize.STRING(64), allowNull: true });
    await add('verifyTokenExpiresAt', { type: Sequelize.DATE, allowNull: true });
    await add('verifySentAt', { type: Sequelize.DATE, allowNull: true });
    await add('resetTokenHash', { type: Sequelize.STRING(64), allowNull: true });
    await add('resetTokenExpiresAt', { type: Sequelize.DATE, allowNull: true });
    await add('resetSentAt', { type: Sequelize.DATE, allowNull: true });
    await add('tokenVersion', { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 });
    await add('revision', { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 });

    await queryInterface.addIndex('Users', ['verifyTokenHash']);
    await queryInterface.addIndex('Users', ['resetTokenHash']);
    await queryInterface.addIndex('Users', ['role']);

    // Учётные записи, созданные до появления подтверждения, считаются подтверждёнными
    await queryInterface.sequelize.query(
      'UPDATE "Users" SET "emailVerifiedAt" = "createdAt" WHERE "emailVerifiedAt" IS NULL'
    );
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('Users', ['verifyTokenHash']);
    await queryInterface.removeIndex('Users', ['resetTokenHash']);
    await queryInterface.removeIndex('Users', ['role']);
    for (const column of [
      'emailVerifiedAt', 'verifyTokenHash', 'verifyTokenExpiresAt', 'verifySentAt',
      'resetTokenHash', 'resetTokenExpiresAt', 'resetSentAt', 'tokenVersion', 'revision',
    ]) {
      await queryInterface.removeColumn('Users', column);
    }
  },
};
