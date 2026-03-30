import firestore from '@react-native-firebase/firestore';

const ensureDefaultAdmin = async () => {
  const adminRef = firestore().collection('users').where('role', '==', 'admin');
  const snapshot = await adminRef.get();
  if (snapshot.empty) {
    await firestore().collection('users').add({
      name: 'Vijay Admin',
      mobile: '9876543210',
      password: 'admin123',
      location: 'Chennai',
      role: 'admin'
    });
    console.log('✅ Default admin created');
  } else {
    console.log('Admin already exists');
  }
};

export default ensureDefaultAdmin;
