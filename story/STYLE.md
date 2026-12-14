# The KC animation style (standard for every story episode)

Owner's brief, adopted 2026-12-14. Every episode, rig change and review is judged against it.

## The brief

**The KC animation style, in depth**

KC figures are stickmen in silhouette, but they are not crude stick figures. They are fully rigged characters with personalities, weight, muscle and acting range. The simplicity is in the outline. Everything else, movement, expression, body language, timing, is engineered to a high standard. If a viewer can tell who a character is, what they feel and what they are about to do, purely from posture and movement with the sound off, the animation is doing its job.

**Character construction**

Each figure is built on a proper skeleton rig, not drawn line by line. Spine with multiple segments so the torso can bend, twist, arch and slump. Shoulders and hips as separate masses that counter rotate when walking or running. Arms and legs with shoulder, elbow, wrist and hip, knee, ankle joints, each with natural limits so limbs never bend backwards or fold impossibly unless the gag demands it.

The body itself has a defined outline, not a single uniform line. Limbs taper, thicker at the thigh and upper arm, thinner at the wrist and ankle, so you read muscle mass and direction even in silhouette. When a character flexes, strains or lifts something heavy, the outline responds: biceps bulge, forearms swell, calves tighten, the back widens. It is suggested anatomy, drawn with line weight and shape change rather than detail. A strong character and a weak character should be distinguishable standing still, purely by posture, proportions and how their outline carries tension.

Heads are simple shapes with room for expression. Eyes that can widen, narrow, dart and blink. Brows that raise, lower and angle. A mouth that can grin, grimace, grit, gasp and smirk. Expression changes are animated, not swapped. A face should travel through an emotion, surprise into fear into determination, with the whole head and body joining in.

Hands and feet matter more than people expect. Fingers for gripping, pointing, counting, trembling. Feet that plant, pivot, drag and push off. Bad stickman animation floats. KC animation has contact: feet meet the ground with weight, hands grip objects and objects push back.

**Movement engineering**

Every movement follows real animation principles. Anticipation before action, a crouch before a jump, a wind back before a punch. Follow through after it, limbs and clothing settling after the main motion stops. Squash and stretch on impact and exertion, kept tasteful so characters feel elastic and alive rather than rubbery. Ease in and ease out on everything, nothing moves at one constant speed, because constant speed is what makes cheap animation look robotic.

Weight is the big one, especially for superhuman stories. A character carrying something impossibly heavy moves differently in every joint: knees soft, spine compressed, steps short and grinding, arms trembling under load, breath visible in the chest. When that weight comes off, the same body explodes upward, light, fast, almost floating for a beat before control returns. The contrast between loaded movement and unloaded movement is the storytelling. The audience must feel the physics in their own body while watching.

Muscle movement is timed in chains. A punch starts in the feet, rotates through the hips, travels up the spine, shoulders turn, arm extends last. A lift starts with grip, then legs drive, back braces, arms shake. Nothing moves in isolation. That kinetic chain is what separates engineered animation from figures waving limbs around.

**Body language and personality**

Each character has a movement signature. One walks chest out, chin up, arms swinging wide. Another shuffles, shoulders rounded, head down, hands in pockets. A confident character takes up space and moves with economy, few gestures, each one deliberate. A nervous character fidgets, shifts weight foot to foot, touches their face, over gestures. Personality lives in idle animation as much as action. Standing still should never mean frozen. Breathing, blinking, small weight shifts, glancing around. The character is alive between lines.

Acting beats are physical first, facial second. Shock is a full body recoil, not just wide eyes. Exhaustion is posture collapsing in stages. Determination is a slow straightening, jaw set, fists closing. Comedy comes from timing and contrast, the huge effort for the tiny result, the casual shrug after the impossible feat. Characters react to each other too, eyelines match, one character's flinch triggers another's laugh. Scenes feel performed, not assembled.

**World, camera and finish**

Environments are richer than the characters, deliberately. Detailed backgrounds, real lighting, shadows that ground the figures, reflections, atmosphere, depth of field. The simple character against a cinematic world is the KC look: iconic figures, premium world. Camera work is film language. Tracking shots that run alongside a sprint, low angles that make a character tower, close ups for expression beats, wide shots that sell scale when something enormous is lifted. Camera shake on impacts, speed lines and motion blur on fast movement, particles, dust, debris and shockwaves when power is unleashed.

Effects follow the same rule as bodies: they have weight and consequence. Floors crack in stages, not instantly. Dust settles slowly. A shockwave bends grass, clothes and hair as it passes. Power is shown by what it does to the world around the character, not just by glowing lines on the character.

**The standard in one line**

Recognisable KC stickmen, engineered like real animated characters: rigged bodies with suggested muscle, expressive faces, personality in every posture, physics in every movement, cinematic world and camera around them. Simple to recognise, impossible to mistake for cheap animation.

## Where the rig stands today (gap analysis, 2026-12-14)

| Brief | FluidStick today | Gap |
|---|---|---|
| Multi-segment spine | One curved torso stroke (pelvis to neck) with lean/tilt | Needs 3-segment spine: arch, slump, twist |
| Shoulders/hips counter-rotate | Walk cycle swings limbs; no separate shoulder/hip masses | Add shoulder and hip offsets that counter-rotate |
| Joint limits | 2-bone IK bends one way | Mostly met; add ankle and wrist |
| Tapered outline, suggested muscle | Uniform line width per limb | **Biggest visual gap**: tapered filled limbs, bulge on strain |
| Animated expressions, blink, eye darts | Expressions swap instantly; no blink | Blend shapes for brows/eyes/mouth; blink and saccades |
| Fingers, planted feet | Hand gestures (fist, point, grip); flat foot stroke | Finger poses, foot roll and push-off |
| Anticipation / follow-through / squash | `hop` has anticipation and squash | Generalise to every action |
| Weight (loaded vs unloaded) | `carry` exists, no load response | Load parameter: soft knees, short steps, tremble |
| Movement signature per character | Colour and accessories only | Per-character gait and idle parameters in `characters.json` |
| Idle life | Static between actions | Breathing, weight shifts, glances by default |
| Cinematic world and camera | Met in ep001 (parallax, light, weather, grain, camera) | Add shadows, depth of field, motion blur |

## How we get there

Rig v2 is done in steps. Each step is checked on a test scene against this brief and must not break the KC silhouette (ink body, cream head, the stickman you recognise):
1. Tapered limbs and the muscle response, plus a three-segment spine.
2. Expressions that blend rather than swap, blinking and breathing at idle.
3. Weight: a load parameter, and anticipation and follow-through on every action.
4. A movement signature for each character, plus finger and foot detail.
