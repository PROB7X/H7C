const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.static(__dirname));

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

const PORT = 8989;
const DATA_DIR = path.join(__dirname, 'data');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);

const readData = (file) => {
    const filePath = path.join(DATA_DIR, file);
    if (!fs.existsSync(filePath)) fs.writeFileSync(filePath, '[]');
    try { return JSON.parse(fs.readFileSync(filePath, 'utf8')); } 
    catch { return []; }
};

const writeData = (file, data) => {
    fs.writeFileSync(path.join(DATA_DIR, file), JSON.stringify(data, null, 2));
};

let secret = {};
try {
    secret = JSON.parse(fs.readFileSync(path.join(__dirname, 'secret.json'), 'utf8'));
} catch (e) {
    console.error('ВНИМАНИЕ: secret.json не найден. Создай его.');
}

// Авторизация
app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    if (username === 'HELM77ZX') {
        if (password === secret.HELM77ZX_PASSWORD) {
            return res.json({ success: true, username: 'HELM77ZX', isAdmin: true });
        }
        return res.status(401).json({ success: false, error: 'Неверный пароль HELM77ZX' });
    }
    const users = readData('users.json');
    let user = users.find(u => u.username === username);
    if (!user) {
        user = { username, password, joined: Date.now() };
        users.push(user);
        writeData('users.json', users);
    } else if (user.password !== password) {
        return res.status(401).json({ success: false, error: 'Неверный пароль' });
    }
    res.json({ success: true, username, isAdmin: false });
});

// HELM77ZX: Опубликовать историю
app.post('/api/story', (req, res) => {
    const { username, text } = req.body;
    if (username !== 'HELM77ZX') return res.status(403).json({ error: 'Доступ запрещён' });
    const stories = readData('stories.json');
    stories.push({ id: Date.now(), author: username, text, timestamp: Date.now() });
    writeData('stories.json', stories);
    io.emit('new_story', { author: username, text, timestamp: Date.now() });
    res.json({ success: true });
});

// HELM77ZX: Официальный пост (нельзя выйти)
app.post('/api/broadcast', (req, res) => {
    const { username, text } = req.body;
    if (username !== 'HELM77ZX') return res.status(403).json({ error: 'Доступ запрещён' });
    const messages = readData('messages.json');
    const post = {
        id: Date.now(),
        channel: '__HELM77ZX_OFFICIAL__',
        author: 'HELM77ZX',
        text,
        timestamp: Date.now(),
        isOfficial: true
    };
    messages.push(post);
    writeData('messages.json', messages);
    io.emit('new_message', post);
    res.json({ success: true });
});

// Получить истории (фильтр 24 часа)
app.get('/api/stories', (req, res) => {
    const stories = readData('stories.json');
    const dayAgo = Date.now() - (24 * 60 * 60 * 1000);
    res.json(stories.filter(s => s.timestamp > dayAgo));
});

// Socket.io для чатов
io.on('connection', (socket) => {
    socket.on('join_channel', (channel) => {
        socket.join(channel);
    });
    socket.on('send_message', (data) => {
        const messages = readData('messages.json');
        const msg = { ...data, id: Date.now(), timestamp: Date.now() };
        messages.push(msg);
        writeData('messages.json', messages);
        io.to(data.channel).emit('new_message', msg);
    });
});

server.listen(PORT, '0.0.0.0', () => {
    console.log(`HEL7CHAT запущен на http://0.0.0.0:${PORT}`);
});
