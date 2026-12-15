'use strict';

// Курсовая: версия записи для смены статуса и индекс для проверки пересечений слотов.
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('Consultations', 'revision', {
      type: Sequelize.INTEGER, allowNull: false, defaultValue: 0,
    });
    await queryInterface.addIndex('Consultations', ['doctorId', 'date']);
    await queryInterface.addIndex('Consultations', ['status']);
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('Consultations', ['doctorId', 'date']);
    await queryInterface.removeIndex('Consultations', ['status']);
    await queryInterface.removeColumn('Consultations', 'revision');
  },
};
