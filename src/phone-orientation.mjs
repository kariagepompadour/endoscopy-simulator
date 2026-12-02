// Device Z-X-Y matrix and neutral-frame multiplication adapted from
// abdominal-ultrasound-simulator (MIT). See NOTICE.md.
export function deviceRotation(alpha, beta, gamma) {
  const [a,b,g] = [alpha,beta,gamma].map(angle => angle*Math.PI/180);
  const [ca,cb,cg] = [a,b,g].map(Math.cos);
  const [sa,sb,sg] = [a,b,g].map(Math.sin);
  return [
    [ca*cg-sa*sb*sg, -sa*cb, ca*sg+sa*sb*cg],
    [sa*cg+ca*sb*sg, ca*cb, sa*sg-ca*sb*cg],
    [-cb*sg, sb, cb*cg],
  ];
}

export function relativePhonePose(neutral, current) {
  const dot = (i,j) => neutral[0][i]*current[0][j] +
    neutral[1][i]*current[1][j] + neutral[2][i]*current[2][j];
  const toDegrees = 180/Math.PI;
  return {
    yaw: Math.atan2(-dot(0,1),dot(1,1))*toDegrees,
    pitch: Math.asin(Math.max(-1,Math.min(1,dot(2,1))))*toDegrees,
    roll: Math.atan2(-dot(2,0),dot(2,2))*toDegrees,
  };
}

export function canApplyPhonePose(sensor, {appliedSeq, zeroPending, zeroSeq = 0, pcSteeringEpoch}) {
  return sensor.sensor_active && sensor.seq !== appliedSeq && !zeroPending && sensor.zero_seq >= zeroSeq &&
    (!pcSteeringEpoch || sensor.resumeSteeringEpoch === pcSteeringEpoch);
}
