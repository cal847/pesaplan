const { withAppBuildGradle } = require('expo/config-plugins');

module.exports = function withUploadSigning(config) {
  return withAppBuildGradle(config, (mod) => {
    let src = mod.modResults.contents;

    if (src.includes('PESABUDGE_STORE_FILE')) return mod;

    const releaseSigning = `
        release {
            if (project.hasProperty('PESABUDGE_STORE_FILE')) {
                storeFile file(PESABUDGE_STORE_FILE)
                storePassword PESABUDGE_STORE_PASSWORD
                keyAlias PESABUDGE_KEY_ALIAS
                keyPassword PESABUDGE_KEY_PASSWORD
            }
        }`;

    if (!src.includes('pesabudge.apk')) {
        src += `

        android.applicationVariants.all { variant ->
            variant.outputs.all {
                outputFileName = "pesabudge.apk"
            }
        }
        `;
        }
        
    src = src.replace(/signingConfigs\s*\{/, (m) => `${m}${releaseSigning}`);

    src = src.replace(
      /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig\s+signingConfigs\.debug/,
      '$1signingConfig signingConfigs.release'
    );

    mod.modResults.contents = src;
    return mod;
  });
};