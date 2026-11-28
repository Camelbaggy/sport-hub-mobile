const { withProjectBuildGradle } = require('@expo/config-plugins');

const NOTIFEE_MAVEN_REPO =
  'maven { url "$rootDir/../node_modules/@notifee/react-native/android/libs" }';

/**
 * Ensures @notifee/react-native's bundled local Maven repository is declared
 * in android/build.gradle so Gradle resolves app.notifee:core cleanly in CI/EAS.
 */
module.exports = function withNotifeeMavenRepo(config) {
  return withProjectBuildGradle(config, (modConfig) => {
    if (modConfig.modResults.language !== 'groovy') {
      return modConfig;
    }

    const contents = modConfig.modResults.contents;
    if (contents.includes('@notifee/react-native/android/libs')) {
      return modConfig;
    }

    const jitpackPattern = /maven\s*\{\s*url\s*['"]https:\/\/www\.jitpack\.io['"]\s*\}/;
    if (jitpackPattern.test(contents)) {
      modConfig.modResults.contents = contents.replace(
        jitpackPattern,
        (match) => `${match}\n        ${NOTIFEE_MAVEN_REPO}`
      );
      return modConfig;
    }

    const allProjectsRepos = /allprojects\s*\{\s*repositories\s*\{/;
    if (allProjectsRepos.test(contents)) {
      modConfig.modResults.contents = contents.replace(
        allProjectsRepos,
        (match) => `${match}\n        ${NOTIFEE_MAVEN_REPO}`
      );
    }

    return modConfig;
  });
};
