const answer = async () => ({ status: 'granted', granted: true, canAskAgain: true, expires: 'never', ios: { scope: 'whenInUse' }, scope: 'whenInUse' })
export default { getPermissionsAsync: answer, requestPermissionsAsync: answer }
