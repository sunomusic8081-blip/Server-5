const {Server}=require('socket.io');
const jwt=require('jsonwebtoken');
const cfg=require('./server-config').loadConfig();
const {query}=require('./server-db');
function attachRealtime(httpServer){
  const io=new Server(httpServer,{cors:{origin:(origin,cb)=>{if(!origin||cfg.corsOrigins.includes(origin))return cb(null,true);return cb(new Error('Origem não permitida pelo CORS.'));},credentials:true},maxHttpBufferSize:1e6,pingInterval:25000,pingTimeout:20000});
  const online=new Map();
  io.use(async(socket,next)=>{
    try{
      const token=socket.handshake.auth?.token||String(socket.handshake.headers.authorization||'').replace(/^Bearer /,'');
      if(!token)return next(new Error('Autenticação necessária.'));
      const payload=jwt.verify(token,cfg.jwtSecret,{issuer:'mirafriends'});
      const r=await query(`SELECT u.id,u.account_status,u.deleted_at,s.id AS session_id FROM mf_users u JOIN mf_sessions s ON s.user_id=u.id WHERE u.id=$1 AND s.id=$2 AND s.revoked_at IS NULL AND s.expires_at>NOW()`,[payload.sub,payload.sid]);
      if(!r.rowCount||r.rows[0].deleted_at||r.rows[0].account_status==='deleted')return next(new Error('Sessão inválida.'));
      socket.userId=r.rows[0].id;socket.sessionId=payload.sid;next();
    }catch(e){next(new Error('Token inválido.'));}
  });
  io.on('connection',socket=>{
    const userId=socket.userId;socket.join(`user:${userId}`);
    online.set(userId,(online.get(userId)||0)+1);
    socket.on('presence:join',async()=>{
      try{const f=await query(`SELECT CASE WHEN requester_id=$1 THEN addressee_id ELSE requester_id END AS id FROM mf_friendships WHERE status='accepted' AND (requester_id=$1 OR addressee_id=$1)`,[userId]);for(const friend of f.rows)socket.join(`user:${friend.id}`);for(const friend of f.rows)io.to(`user:${friend.id}`).emit('presence:update',{userId,status:'online'});}catch(e){socket.emit('server:error',{message:'Não foi possível sincronizar presença.'});}
    });
    socket.on('conversation:join',async payload=>{
      const id=String(payload?.conversationId||'');if(!id)return;
      try{const r=await query('SELECT 1 FROM mf_conversation_members WHERE conversation_id=$1 AND user_id=$2',[id,userId]);if(r.rowCount)socket.join(`conversation:${id}`);else socket.emit('server:error',{message:'Você não pertence a esta conversa.'});}catch(e){socket.emit('server:error',{message:'Falha ao entrar na conversa.'});}
    });
    socket.on('typing:start',async payload=>{const id=String(payload?.conversationId||'');if(!id)return;const r=await query('SELECT 1 FROM mf_conversation_members WHERE conversation_id=$1 AND user_id=$2',[id,userId]);if(r.rowCount)socket.to(`conversation:${id}`).emit('typing:update',{conversationId:id,userId,typing:true});});
    socket.on('typing:stop',payload=>{const id=String(payload?.conversationId||'');if(id)socket.to(`conversation:${id}`).emit('typing:update',{conversationId:id,userId,typing:false});});
    socket.on('call:join',async payload=>{const callId=String(payload?.callId||'');if(!callId)return;const r=await query("SELECT id FROM mf_calls WHERE id=$1 AND (caller_id=$2 OR callee_id=$2) AND status IN ('ringing','accepted')",[callId,userId]);if(r.rowCount)socket.join(`call:${callId}`);});
    socket.on('call:signal',async payload=>{
      const callId=String(payload?.callId||'');const signal=payload?.signal;if(!callId||!signal||typeof signal!=='object')return;
      try{const r=await query("SELECT caller_id,callee_id FROM mf_calls WHERE id=$1 AND (caller_id=$2 OR callee_id=$2) AND status IN ('ringing','accepted')",[callId,userId]);if(!r.rowCount)return;const target=r.rows[0].caller_id===userId?r.rows[0].callee_id:r.rows[0].caller_id;io.to(`user:${target}`).emit('call:signal',{callId,from:userId,signal});}catch(e){socket.emit('server:error',{message:'Falha na sinalização da chamada.'});}
    });
    socket.on('disconnect',()=>{
      const count=Math.max(0,(online.get(userId)||1)-1);if(count===0){online.delete(userId);query(`SELECT CASE WHEN requester_id=$1 THEN addressee_id ELSE requester_id END AS id FROM mf_friendships WHERE status='accepted' AND (requester_id=$1 OR addressee_id=$1)`,[userId]).then(f=>f.rows.forEach(x=>io.to(`user:${x.id}`).emit('presence:update',{userId,status:'offline'}))).catch(()=>{});}else online.set(userId,count);
    });
  });
  global.__MIRAFRIENDS_IO__=io;
  return io;
}
module.exports={attachRealtime};
