import securityRules from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'api/**/*', 'src/**/*'],
  },
  securityRules.configs['flat/recommended'],
];
