/**
 * Remotion entry point.
 * Registers the DemoWalkthrough composition.
 * This file is bundled by Remotion's bundler.
 */

const { registerRoot, Composition } = require('remotion');
const React = require('react');
const { DemoComposition } = require('./composition.jsx');

function Root() {
  return (
    <>
      <Composition
        id="DemoWalkthrough"
        component={DemoComposition}
        durationInFrames={450}   // 15 seconds at 30fps
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          screenshots:  [],
          businessName: 'Business Name',
          tagline:      'Powered by DexterLabs',
          accentColor:  '#C9A84C',
        }}
      />
    </>
  );
}

registerRoot(Root);