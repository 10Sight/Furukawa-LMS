import { executeQuery } from '../../db/mssqlHelper.js';
import PTMModel from '../../models/ptm/ptm.model.js';

export async function login(req, res) {
  try {
    await PTMModel.ensureInitialized();
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ success: false, message: 'Username and password are required' });
    }

    const trimmedUser = String(username).trim();
    const trimmedPass = String(password).trim();

    const [rows] = await executeQuery(
      'SELECT * FROM dbo.ptm_users WHERE LOWER(username) = LOWER(?)',
      [trimmedUser]
    );
    const user = rows?.[0];

    if (!user || user.password !== trimmedPass) {
      return res.status(401).json({ success: false, message: 'Invalid username or password' });
    }

    return res.json({
      success: true,
      message: 'Login successful',
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        employeeId: user.employee_id,
        department: user.department,
        role: user.role,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

export async function getCurrentUser(req, res) {
  try {
    await PTMModel.ensureInitialized();
    const username = req.query.username || 'Shivampanday';
    const [rows] = await executeQuery(
      'SELECT * FROM dbo.ptm_users WHERE LOWER(username) = LOWER(?)',
      [String(username).trim()]
    );
    const user = rows?.[0];
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    return res.json({
      success: true,
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        employeeId: user.employee_id,
        department: user.department,
        role: user.role,
      },
    });
  } catch (error) {
    console.error('getCurrentUser error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

export function logout(req, res) {
  return res.json({ success: true, message: 'Logged out successfully' });
}
