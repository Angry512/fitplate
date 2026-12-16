// Exercise library. Row: [name, muscle, equipment, type?]
// type: wr = weight × reps (default) · bw = bodyweight reps (+ optional added weight) · time = seconds (+ optional weight) · cardio = minutes + miles
window.MUSCLES = ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Forearms', 'Quads', 'Hamstrings', 'Glutes', 'Calves', 'Abs', 'Full Body', 'Cardio'];
window.EXERCISES = [
  // Chest
  ['Bench Press', 'Chest', 'Barbell'], ['Incline Bench Press', 'Chest', 'Barbell'], ['Decline Bench Press', 'Chest', 'Barbell'], ['Paused Bench Press', 'Chest', 'Barbell'], ['Floor Press', 'Chest', 'Barbell'],
  ['Bench Press', 'Chest', 'Dumbbell'], ['Incline Bench Press', 'Chest', 'Dumbbell'], ['Decline Bench Press', 'Chest', 'Dumbbell'], ['Chest Fly', 'Chest', 'Dumbbell'], ['Incline Chest Fly', 'Chest', 'Dumbbell'], ['Squeeze Press', 'Chest', 'Dumbbell'],
  ['Bench Press', 'Chest', 'Smith Machine'], ['Incline Bench Press', 'Chest', 'Smith Machine'], ['Chest Press', 'Chest', 'Machine'], ['Incline Chest Press', 'Chest', 'Machine'], ['Decline Chest Press', 'Chest', 'Machine'], ['Pec Deck', 'Chest', 'Machine'],
  ['Cable Crossover', 'Chest', 'Cable'], ['Low-to-High Cable Fly', 'Chest', 'Cable'], ['High-to-Low Cable Fly', 'Chest', 'Cable'], ['Single-Arm Cable Press', 'Chest', 'Cable'], ['Landmine Press', 'Chest', 'Landmine'], ['Svend Press', 'Chest', 'Plate'],
  ['Push-Up', 'Chest', 'Bodyweight', 'bw'], ['Incline Push-Up', 'Chest', 'Bodyweight', 'bw'], ['Decline Push-Up', 'Chest', 'Bodyweight', 'bw'], ['Weighted Push-Up', 'Chest', 'Plate', 'bw'], ['Chest Dip', 'Chest', 'Bodyweight', 'bw'], ['Assisted Dip', 'Chest', 'Machine'],
  // Back
  ['Deadlift', 'Back', 'Barbell'], ['Deficit Deadlift', 'Back', 'Barbell'], ['Rack Pull', 'Back', 'Barbell'], ['Trap Bar Deadlift', 'Back', 'Trap Bar'], ['Bent-Over Row', 'Back', 'Barbell'], ['Pendlay Row', 'Back', 'Barbell'], ['Seal Row', 'Back', 'Barbell'], ['T-Bar Row', 'Back', 'Landmine'], ['Meadows Row', 'Back', 'Landmine'],
  ['Single-Arm Row', 'Back', 'Dumbbell'], ['Chest-Supported Row', 'Back', 'Dumbbell'], ['Kroc Row', 'Back', 'Dumbbell'], ['Pullover', 'Back', 'Dumbbell'],
  ['Seated Cable Row', 'Back', 'Cable'], ['Wide-Grip Cable Row', 'Back', 'Cable'], ['Single-Arm Cable Row', 'Back', 'Cable'], ['Lat Pulldown', 'Back', 'Cable'], ['Close-Grip Lat Pulldown', 'Back', 'Cable'], ['Single-Arm Lat Pulldown', 'Back', 'Cable'], ['Straight-Arm Pulldown', 'Back', 'Cable'],
  ['Row', 'Back', 'Machine'], ['Iso-Lateral Row', 'Back', 'Machine'], ['Iso-Lateral Pulldown', 'Back', 'Machine'], ['Assisted Pull-Up', 'Back', 'Machine'], ['Lat Pulldown', 'Back', 'Machine'],
  ['Pull-Up', 'Back', 'Bodyweight', 'bw'], ['Chin-Up', 'Back', 'Bodyweight', 'bw'], ['Neutral-Grip Pull-Up', 'Back', 'Bodyweight', 'bw'], ['Weighted Pull-Up', 'Back', 'Plate', 'bw'], ['Inverted Row', 'Back', 'Bodyweight', 'bw'], ['Back Extension', 'Back', 'Bodyweight', 'bw'],
  ['Shrug', 'Back', 'Barbell'], ['Shrug', 'Back', 'Dumbbell'], ['Shrug', 'Back', 'Machine'], ['Good Morning', 'Back', 'Barbell'],
  // Shoulders
  ['Overhead Press', 'Shoulders', 'Barbell'], ['Seated Overhead Press', 'Shoulders', 'Barbell'], ['Push Press', 'Shoulders', 'Barbell'], ['Behind-the-Neck Press', 'Shoulders', 'Barbell'],
  ['Shoulder Press', 'Shoulders', 'Dumbbell'], ['Seated Shoulder Press', 'Shoulders', 'Dumbbell'], ['Arnold Press', 'Shoulders', 'Dumbbell'], ['Shoulder Press', 'Shoulders', 'Machine'], ['Shoulder Press', 'Shoulders', 'Smith Machine'],
  ['Lateral Raise', 'Shoulders', 'Dumbbell'], ['Lateral Raise', 'Shoulders', 'Cable'], ['Lateral Raise', 'Shoulders', 'Machine'], ['Lean-Away Lateral Raise', 'Shoulders', 'Dumbbell'],
  ['Front Raise', 'Shoulders', 'Dumbbell'], ['Front Raise', 'Shoulders', 'Plate'], ['Front Raise', 'Shoulders', 'Cable'],
  ['Rear Delt Fly', 'Shoulders', 'Dumbbell'], ['Reverse Pec Deck', 'Shoulders', 'Machine'], ['Rear Delt Fly', 'Shoulders', 'Cable'], ['Face Pull', 'Shoulders', 'Cable'],
  ['Upright Row', 'Shoulders', 'Barbell'], ['Upright Row', 'Shoulders', 'Cable'], ['Pike Push-Up', 'Shoulders', 'Bodyweight', 'bw'], ['Handstand Push-Up', 'Shoulders', 'Bodyweight', 'bw'],
  // Biceps
  ['Bicep Curl', 'Biceps', 'Barbell'], ['Bicep Curl', 'Biceps', 'EZ Bar'], ['Bicep Curl', 'Biceps', 'Dumbbell'], ['Hammer Curl', 'Biceps', 'Dumbbell'], ['Incline Curl', 'Biceps', 'Dumbbell'], ['Concentration Curl', 'Biceps', 'Dumbbell'], ['Spider Curl', 'Biceps', 'Dumbbell'], ['Zottman Curl', 'Biceps', 'Dumbbell'],
  ['Preacher Curl', 'Biceps', 'EZ Bar'], ['Preacher Curl', 'Biceps', 'Dumbbell'], ['Preacher Curl', 'Biceps', 'Machine'], ['Bicep Curl', 'Biceps', 'Cable'], ['Bayesian Curl', 'Biceps', 'Cable'], ['Rope Hammer Curl', 'Biceps', 'Cable'], ['Bicep Curl', 'Biceps', 'Machine'], ['Drag Curl', 'Biceps', 'Barbell'],
  // Triceps
  ['Triceps Pushdown (Rope)', 'Triceps', 'Cable'], ['Triceps Pushdown (Bar)', 'Triceps', 'Cable'], ['Single-Arm Pushdown', 'Triceps', 'Cable'], ['Overhead Triceps Extension', 'Triceps', 'Cable'], ['Overhead Triceps Extension', 'Triceps', 'Dumbbell'],
  ['Skull Crusher', 'Triceps', 'EZ Bar'], ['Skull Crusher', 'Triceps', 'Dumbbell'], ['Close-Grip Bench Press', 'Triceps', 'Barbell'], ['JM Press', 'Triceps', 'Barbell'], ['Triceps Kickback', 'Triceps', 'Dumbbell'], ['Triceps Kickback', 'Triceps', 'Cable'],
  ['Triceps Extension', 'Triceps', 'Machine'], ['Triceps Dip', 'Triceps', 'Bodyweight', 'bw'], ['Bench Dip', 'Triceps', 'Bodyweight', 'bw'], ['Diamond Push-Up', 'Triceps', 'Bodyweight', 'bw'],
  // Forearms
  ['Wrist Curl', 'Forearms', 'Barbell'], ['Wrist Curl', 'Forearms', 'Dumbbell'], ['Reverse Wrist Curl', 'Forearms', 'Dumbbell'], ['Reverse Curl', 'Forearms', 'EZ Bar'], ["Farmer's Carry", 'Forearms', 'Dumbbell', 'time'], ['Dead Hang', 'Forearms', 'Bodyweight', 'time'], ['Plate Pinch', 'Forearms', 'Plate', 'time'],
  // Quads
  ['Squat', 'Quads', 'Barbell'], ['Front Squat', 'Quads', 'Barbell'], ['Pause Squat', 'Quads', 'Barbell'], ['Box Squat', 'Quads', 'Barbell'], ['Safety Bar Squat', 'Quads', 'Barbell'], ['Zercher Squat', 'Quads', 'Barbell'],
  ['Squat', 'Quads', 'Smith Machine'], ['Hack Squat', 'Quads', 'Machine'], ['Pendulum Squat', 'Quads', 'Machine'], ['Belt Squat', 'Quads', 'Machine'], ['Leg Press', 'Quads', 'Machine'], ['Single-Leg Press', 'Quads', 'Machine'], ['Leg Extension', 'Quads', 'Machine'], ['Hip Adduction', 'Quads', 'Machine'],
  ['Goblet Squat', 'Quads', 'Dumbbell'], ['Goblet Squat', 'Quads', 'Kettlebell'], ['Bulgarian Split Squat', 'Quads', 'Dumbbell'], ['Split Squat', 'Quads', 'Barbell'], ['Walking Lunge', 'Quads', 'Dumbbell'], ['Reverse Lunge', 'Quads', 'Dumbbell'], ['Lunge', 'Quads', 'Barbell'], ['Step-Up', 'Quads', 'Dumbbell'],
  ['Bodyweight Squat', 'Quads', 'Bodyweight', 'bw'], ['Sissy Squat', 'Quads', 'Bodyweight', 'bw'], ['Pistol Squat', 'Quads', 'Bodyweight', 'bw'], ['Wall Sit', 'Quads', 'Bodyweight', 'time'],
  // Hamstrings
  ['Romanian Deadlift', 'Hamstrings', 'Barbell'], ['Romanian Deadlift', 'Hamstrings', 'Dumbbell'], ['Stiff-Leg Deadlift', 'Hamstrings', 'Barbell'], ['Single-Leg Romanian Deadlift', 'Hamstrings', 'Dumbbell'],
  ['Lying Leg Curl', 'Hamstrings', 'Machine'], ['Seated Leg Curl', 'Hamstrings', 'Machine'], ['Standing Leg Curl', 'Hamstrings', 'Machine'], ['Nordic Curl', 'Hamstrings', 'Bodyweight', 'bw'], ['Glute-Ham Raise', 'Hamstrings', 'Bodyweight', 'bw'], ['Kettlebell Swing', 'Hamstrings', 'Kettlebell'],
  // Glutes
  ['Hip Thrust', 'Glutes', 'Barbell'], ['Hip Thrust', 'Glutes', 'Machine'], ['Hip Thrust', 'Glutes', 'Smith Machine'], ['Glute Bridge', 'Glutes', 'Barbell'], ['Glute Bridge', 'Glutes', 'Bodyweight', 'bw'], ['Sumo Deadlift', 'Glutes', 'Barbell'],
  ['Cable Kickback', 'Glutes', 'Cable'], ['Cable Pull-Through', 'Glutes', 'Cable'], ['Hip Abduction', 'Glutes', 'Machine'], ['Reverse Hyperextension', 'Glutes', 'Machine'], ['Frog Pump', 'Glutes', 'Bodyweight', 'bw'],
  // Calves
  ['Standing Calf Raise', 'Calves', 'Machine'], ['Seated Calf Raise', 'Calves', 'Machine'], ['Calf Press on Leg Press', 'Calves', 'Machine'], ['Calf Raise', 'Calves', 'Smith Machine'], ['Single-Leg Calf Raise', 'Calves', 'Dumbbell'], ['Donkey Calf Raise', 'Calves', 'Machine'],
  // Abs
  ['Crunch', 'Abs', 'Bodyweight', 'bw'], ['Cable Crunch', 'Abs', 'Cable'], ['Crunch', 'Abs', 'Machine'], ['Hanging Leg Raise', 'Abs', 'Bodyweight', 'bw'], ['Hanging Knee Raise', 'Abs', 'Bodyweight', 'bw'], ['Lying Leg Raise', 'Abs', 'Bodyweight', 'bw'],
  ['Ab Wheel Rollout', 'Abs', 'Bodyweight', 'bw'], ['Decline Sit-Up', 'Abs', 'Bodyweight', 'bw'], ['Russian Twist', 'Abs', 'Plate', 'bw'], ['Bicycle Crunch', 'Abs', 'Bodyweight', 'bw'], ['V-Up', 'Abs', 'Bodyweight', 'bw'], ['Dead Bug', 'Abs', 'Bodyweight', 'bw'], ['Dragon Flag', 'Abs', 'Bodyweight', 'bw'],
  ['Pallof Press', 'Abs', 'Cable'], ['Woodchopper', 'Abs', 'Cable'], ['Plank', 'Abs', 'Bodyweight', 'time'], ['Side Plank', 'Abs', 'Bodyweight', 'time'], ['Hollow Hold', 'Abs', 'Bodyweight', 'time'], ['Mountain Climber', 'Abs', 'Bodyweight', 'bw'],
  // Full body
  ['Power Clean', 'Full Body', 'Barbell'], ['Hang Clean', 'Full Body', 'Barbell'], ['Clean and Jerk', 'Full Body', 'Barbell'], ['Snatch', 'Full Body', 'Barbell'], ['Thruster', 'Full Body', 'Barbell'], ['Thruster', 'Full Body', 'Dumbbell'],
  ['Turkish Get-Up', 'Full Body', 'Kettlebell'], ['Burpee', 'Full Body', 'Bodyweight', 'bw'], ['Battle Ropes', 'Full Body', 'Other', 'time'], ['Sled Push', 'Full Body', 'Other', 'cardio'],
  // Cardio
  ['Running', 'Cardio', 'Other', 'cardio'], ['Treadmill Run', 'Cardio', 'Machine', 'cardio'], ['Incline Treadmill Walk', 'Cardio', 'Machine', 'cardio'], ['Walking', 'Cardio', 'Other', 'cardio'], ['Cycling', 'Cardio', 'Other', 'cardio'], ['Stationary Bike', 'Cardio', 'Machine', 'cardio'],
  ['Rowing Machine', 'Cardio', 'Machine', 'cardio'], ['Elliptical', 'Cardio', 'Machine', 'cardio'], ['Stair Climber', 'Cardio', 'Machine', 'cardio'], ['Jump Rope', 'Cardio', 'Other', 'time'], ['Swimming', 'Cardio', 'Other', 'cardio'], ['Hiking', 'Cardio', 'Other', 'cardio'], ['Basketball', 'Cardio', 'Other', 'cardio']
];

// v2.5: Planet Fitness-style equipment (Smith machines, selectorized machines, the 30-minute circuit). Append only: ids are slug(name-equipment), so never rename rows.
window.EXERCISES.push(
  ['Decline Bench Press', 'Chest', 'Smith Machine'], ['Close-Grip Bench Press', 'Triceps', 'Smith Machine'],
  ['Bent-Over Row', 'Back', 'Smith Machine'], ['Shrug', 'Back', 'Smith Machine'], ['Inverted Row', 'Back', 'Smith Machine', 'bw'],
  ['Upright Row', 'Shoulders', 'Smith Machine'], ['Front Squat', 'Quads', 'Smith Machine'], ['Split Squat', 'Quads', 'Smith Machine'],
  ['Bulgarian Split Squat', 'Quads', 'Smith Machine'], ['Reverse Lunge', 'Quads', 'Smith Machine'], ['Romanian Deadlift', 'Hamstrings', 'Smith Machine'],
  ['Deadlift', 'Back', 'Smith Machine'], ['Glute Bridge', 'Glutes', 'Smith Machine'],
  ['Back Extension', 'Back', 'Machine'], ['Pullover', 'Back', 'Machine'], ['High Row', 'Back', 'Machine'], ['Low Row', 'Back', 'Machine'],
  ['Seated Dip', 'Triceps', 'Machine'], ['Rear Delt Fly', 'Shoulders', 'Machine'], ['Glute Kickback', 'Glutes', 'Machine'],
  ['Torso Rotation', 'Abs', 'Machine'], ['Ab Crunch', 'Abs', 'Machine'], ['Captain\'s Chair Knee Raise', 'Abs', 'Bodyweight', 'bw'],
  ['Arc Trainer', 'Cardio', 'Machine', 'cardio'], ['30-Minute Circuit', 'Cardio', 'Machine', 'cardio']
);
