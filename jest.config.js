const expoModulePreset = require('expo-module-scripts/jest-preset');

const nodeProject = expoModulePreset.projects.find(
  (project) => project.displayName?.name === 'Node'
);

const typeScriptTransformPattern = '^.+\\.tsx?$';
const typeScriptTransform = nodeProject.transform?.[typeScriptTransformPattern];

if (!typeScriptTransform) {
  throw new Error('Expo module Jest preset is missing its TypeScript transform.');
}

module.exports = {
  ...nodeProject,
  // expo-module-scripts 56 places Babel's broad JS/TS transform before ts-jest.
  // Jest uses the first matching transform, so keep the TS-specific entry first.
  transform: {
    [typeScriptTransformPattern]: typeScriptTransform,
    ...Object.fromEntries(
      Object.entries(nodeProject.transform).filter(
        ([pattern]) => pattern !== typeScriptTransformPattern
      )
    ),
  },
  prettierPath: expoModulePreset.prettierPath,
};
