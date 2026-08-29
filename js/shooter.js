// Shooter Game Engine
const MENU_BACKGROUND = 'assets/bg1.jpg';

class ShooterGame {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.resize();
        
        // Game state
        this.isPlaying = false;
        this.isPaused = false;
        this.menuMode = true;
        this.loopRunning = false;
        this.loopToken = 0;
        this.currentLevel = 0;
        this.wave = 1;
        this.score = 0;
        this.health = CONFIG.maxHealth;
        
        // Player
        this.player = {
            x: this.canvas.width / 2,
            y: this.canvas.height - 80,
            width: 40,
            height: 50,
            speed: 5,
            color: '#4a9eff'
        };
        this.shipShape = 'arrow';
        this.shield = 0;
        this.bombs = 1;
        this.bombKeyHeld = false;
        this.flashScreen = 0;
        
        // Arrays
        this.bullets = [];
        this.enemies = [];
        this.particles = [];
        this.stars = [];
        this.pickups = [];
        this.shootingStars = [];
        
        // Boss
        this.boss = null;
        this.bossActive = false;
        this.bossSpawned = false;
        
        // Timing
        this.lastShot = 0;
        this.lastSpawn = 0;
        this.waveEnemiesSpawned = 0;
        this.totalEnemies = CONFIG.enemiesPerWave;
        this.levelCleared = false;
        
        // Input
        this.mouseX = this.canvas.width / 2;
        this.mouseY = this.canvas.height - 80;
        this.isMouseDown = false;
        this.pointerId = null;
        this.keys = {};
        
        // Difficulty scale based on screen size (small screens get calmer play)
        this.speedScale = 1;
        this.hudHeight = 0;
        this.difficultyMul = (typeof CONFIG !== 'undefined' && CONFIG.difficulties) ? CONFIG.difficulties.easy : { enemySpeed: 1, enemyHealth: 1, enemySpawnRate: 1, enemiesPerWave: 7, wavesBeforeBoss: 3, enemyDamage: 1, enemyBulletSpeed: 1, bossHealth: 1, bossSpeed: 1, bossShootRate: 1, bossDamage: 1, playerHealth: 1, powerupChance: 1, bombCount: 1 };
        this.wavesBeforeBoss = CONFIG.wavesBeforeBoss;
        
        // Enemy bullets (fired by the boss)
        this.enemyBullets = [];
        
        // Effects
        this.shakeTime = 0;
        this.shakeMax = 10;
        this.shakeMag = 0;
        this.invincibleUntil = 0;
        this.combo = 0;
        this.comboTimer = 0;
        this.rapidUntil = 0;
        this.lastTrail = 0;
        this.bgTop = '#0a0a1a';
        this.bgBottom = '#1a1a3a';
        this.bgColor = '#4a9eff';
        
        // Background values
        this.bg = {
            nebulaX: 0,
            nebulaY: 0,
            planetX: 0,
            planetY: 0,
            planetR: 0
        };
        this._bgCanvas = null;
        this._bgImgCache = {};
        this._glowCache = {};
        this._hudFrame = 0;
        this._bossTime = 0;
        
// Initialize stars
        this.initStars();
        
        // Event listeners
        this.setupEventListeners();
    }
    
    resize() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
        const minDimension = Math.min(this.canvas.width, this.canvas.height);
        this.speedScale = Math.max(0.6, Math.min(1, minDimension / 700));
        const hudEl = document.getElementById('hud');
        this.hudHeight = hudEl ? hudEl.offsetHeight : 0;
        if (this.player) {
            this.player.y = this.canvas.height - 80;
        }
        if (this.bg) {
            this.bg.nebulaX = window.innerWidth * 0.72;
            this.bg.nebulaY = window.innerHeight * 0.2;
            this.bg.planetX = window.innerWidth * 0.18;
            this.bg.planetY = window.innerHeight * 0.18;
            this.bg.planetR = Math.min(window.innerWidth, window.innerHeight) * 0.13;
        }
    }
    
    initStars() {
        this.stars = [];
        for (let layer = 0; layer < 3; layer++) {
            for (let i = 0; i < 45; i++) {
                this.stars.push({
                    x: Math.random() * this.canvas.width,
                    y: Math.random() * this.canvas.height,
                    size: 0.6 + layer * 1.0,
                    speed: 0.5 + layer * 0.7,
                    alpha: 0.35 + layer * 0.3,
                    layer: layer,
                    twinkle: Math.random() * Math.PI * 2
                });
            }
        }
        this.shootingStars = [];
    }
    
    setupEventListeners() {
        const canvas = this.canvas;
        
        // Unified pointer input (mouse + touch + pen). Pointer capture keeps the
        // loop receiving events even when the cursor/finger leaves the window,
        // so the ship never stops responding mid-drag.
        const handleMove = (e) => {
            const rect = canvas.getBoundingClientRect();
            this.mouseX = e.clientX - rect.left;
            this.mouseY = e.clientY - rect.top;
            if (this.menuMode || !this.isPlaying) return;
            this.player.x = this.mouseX;
            this.player.y = Math.min(Math.max(this.mouseY, this.hudHeight + 16), canvas.height - 60);
        };
        
        const handleDown = (e) => {
            e.preventDefault();
            this.isMouseDown = true;
            if (typeof canvas.setPointerCapture === 'function') {
                try {
                    canvas.setPointerCapture(e.pointerId);
                    this.pointerId = e.pointerId;
                } catch (err) { /* already captured elsewhere */ }
            }
            // On touch, move the ship straight to the touch point
            if (e.pointerType === 'touch') {
                handleMove(e);
            }
        };
        
        const handleUp = () => {
            this.isMouseDown = false;
            if (this.pointerId !== null && typeof canvas.releasePointerCapture === 'function') {
                try {
                    canvas.releasePointerCapture(this.pointerId);
                } catch (err) { /* pointer gone */ }
            }
            this.pointerId = null;
        };
        
        canvas.addEventListener('pointerdown', handleDown);
        canvas.addEventListener('pointermove', handleMove);
        canvas.addEventListener('pointerup', handleUp);
        canvas.addEventListener('pointercancel', handleUp);
        
        // Keyboard (desktop): arrows/WASD to move, Space to fire
        const mapKey = (e) => e.key === ' ' ? 'space' : e.key.toLowerCase();
        window.addEventListener('keydown', (e) => {
            this.keys[mapKey(e)] = true;
            if (e.key === ' ' || e.key.startsWith('Arrow')) e.preventDefault();
        });
        window.addEventListener('keyup', (e) => {
            this.keys[mapKey(e)] = false;
        });
        window.addEventListener('blur', () => {
            this.keys = {};
        });
        
        // Resize
        window.addEventListener('resize', () => this.resize());
    }
    
    startMenu() {
        this.menuMode = true;
        this.isPlaying = true;
        this.isPaused = false;
        this.levelCleared = false;
        this.initStars();
        const level = LEVELS[0];
        this.setBackground(level);
        this.beginLoop();
    }
    
    startLevel(levelId) {
        // Store current difficulty for this level
        this.difficultyMul = (typeof Game !== 'undefined' && Game.getDifficulty) ? Game.getDifficulty() : CONFIG.difficulties.easy;

        this.currentLevel = levelId;
        this.menuMode = false;
        this.wave = 1;
        this.score = 0;
        this.health = Math.round(CONFIG.maxHealth * (this.difficultyMul.playerHealth || 1));
        this.bullets = [];
        this.enemyBullets = [];
        this.enemies = [];
        this.particles = [];
        this.pickups = [];
        this.boss = null;
        this.bossActive = false;
        this.bossSpawned = false;
        this.waveEnemiesSpawned = 0;
        this.totalEnemies = (this.difficultyMul.enemiesPerWave || CONFIG.enemiesPerWave);
        this.wavesBeforeBoss = (this.difficultyMul.wavesBeforeBoss || CONFIG.wavesBeforeBoss);
        this.levelCleared = false;
        this.combo = 0;
        this.comboTimer = 0;
        this.rapidUntil = 0;
        this.invincibleUntil = 0;
        this.shakeTime = 0;
        this.shield = 0;
        this.bombs = (this.difficultyMul.bombCount || 1);
        this.bombKeyHeld = false;
        this.flashScreen = 0;
        this.isPlaying = true;
        this.isPaused = false;
        this.lastShot = 0;
        this.lastSpawn = 0;
        
        // Apply selected ship skin
        const skin = (typeof SHIP_SKINS !== 'undefined' && SHIP_SKINS[Game.selectedShip]) ? SHIP_SKINS[Game.selectedShip] : null;
        if (skin) {
            this.player.color = skin.color;
            this.shipShape = skin.shape;
        }
        
        const bossWarning = document.getElementById('boss-warning');
        if (bossWarning) bossWarning.classList.add('hidden');
        
        // Re-measure now that the HUD is visible and the viewport is settled
        const minDimension = Math.min(this.canvas.width, this.canvas.height);
        this.speedScale = Math.max(0.6, Math.min(1, minDimension / 700));
        const hudEl = document.getElementById('hud');
        this.hudHeight = hudEl ? hudEl.offsetHeight : 0;
        
        const level = LEVELS[levelId];
        this.setBackground(level);
        this.updateHUD();
        this.initStars();
        this.beginLoop();
    }
    
    setBackground(level) {
        this.bgTop = level.bgTop || '#0a0a1a';
        this.bgBottom = level.bgBottom || '#1a1a3a';
        this.bgColor = level.color || '#4a9eff';
        const src = this.menuMode ? MENU_BACKGROUND : (level.bgImage || null);
        this.setBgImage(src);
    }
    
    setBgImage(src) {
        this._bgPainted = null; // force rebuild once the new image is ready
        if (!src) {
            this.bgImage = null;
            return;
        }
        if (!this._bgImgCache[src]) {
            const img = new Image();
            img.src = src;
            this._bgImgCache[src] = img;
        }
        this.bgImage = this._bgImgCache[src];
    }
    
    beginLoop() {
        // Each beginLoop bumps the token so any stale frames from a previous
        // loop immediately bail out, guaranteeing exactly one active loop.
        const token = ++this.loopToken;
        this.loopRunning = true;
        const step = () => {
            if (!this.isPlaying) {
                this.loopRunning = false;
                return;
            }
            if (token !== this.loopToken) {
                return; // stale frame from a previous loop: die quietly
            }
            this.loopRunning = true;
            if (!this.isPaused) {
                if (this.menuMode) {
                    this.updateMenu();
                    this.renderMenu();
                } else {
                    this.update();
                    this.render();
                }
            }
            requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
    }
    
    updateMenu() {
        this.updateStars();
    }
    
    renderMenu() {
        this.drawBackground();
        this.drawStars();
    }
    
    update() {
        const now = Date.now();
        
        this.updateStars();
        this.handleKeyboardMovement();
        
        // Bomb (edge-triggered on the X key)
        if (this.keys['x'] && !this.bombKeyHeld) {
            this.useBomb();
            this.bombKeyHeld = true;
        } else if (!this.keys['x']) {
            this.bombKeyHeld = false;
        }
        
        // Player engine trail
        if (now - this.lastTrail > 16) {
            this.particles.push({
                x: this.player.x + (Math.random() - 0.5) * 8,
                y: this.player.y + 22,
                vx: (Math.random() - 0.5) * 0.6,
                vy: Math.random() * 1.5 + 1.5,
                life: 14,
                maxLife: 14,
                color: Math.random() < 0.5 ? 'rgba(255,150,50,0.9)' : 'rgba(120,200,255,0.9)',
                size: Math.random() * 2 + 1.5,
                alpha: 1
            });
            this.lastTrail = now;
        }
        if (this.particles.length > 400) {
            this.particles.splice(0, this.particles.length - 400);
        }
        
        // Combo timer
        if (now > this.comboTimer) {
            this.combo = 0;
        }
        
        // Shooting (respect rapid-fire power-up)
        const fireRate = now < this.rapidUntil ? 60 : CONFIG.fireRate;
        if ((this.isMouseDown || this.keys['space']) && now - this.lastShot > fireRate) {
            this.shoot();
            this.lastShot = now;
        }
        
        // Spawn enemies
        if (this.levelCleared) {
            // Level already finished (boss defeated), no more spawning
        } else if (this.bossActive) {
            // Boss logic handled below
        } else if (this.enemies.length === 0 && this.waveEnemiesSpawned >= this.totalEnemies) {
            // Wave cleared
            const flawlessWave = this.health >= CONFIG.maxHealth && typeof Game !== 'undefined';
            if (flawlessWave) Game.bumpStat('flawlessWaves', 1);
            this.wave++;
            this.waveEnemiesSpawned = 0;
            if (this.wave > this.wavesBeforeBoss) {
                this.showCallout('⚠ BOSS APPROACHING ⚠');
                this.spawnBoss();
            } else if (flawlessWave) {
                this.showCallout('FLAWLESS WAVE!');
            } else {
                this.showCallout('WAVE ' + this.wave);
            }
        } else if (this.waveEnemiesSpawned < this.totalEnemies && now - this.lastSpawn > CONFIG.enemySpawnRate * (this.difficultyMul.enemySpawnRate || 1)) {
            this.spawnEnemy();
            this.waveEnemiesSpawned++;
            this.lastSpawn = now;
        }
        
        // Update bullets
        this.bullets = this.bullets.filter(bullet => {
            bullet.y -= CONFIG.bulletSpeed;
            return bullet.y > -10;
        });
        
        // Update enemy bullets (fired by the boss, move downwards)
        this.enemyBullets = this.enemyBullets.filter(bullet => {
            bullet.y += bullet.speed;
            bullet.x += bullet.vx || 0;
            if (this.checkCollision(this.player, bullet) && !this.isInvincible()) {
                this.takeDamage(Math.round(8 * (this.difficultyMul.enemyDamage || 1)));
                this.createExplosion(bullet.x, bullet.y, '#ff2a2a');
                return false;
            }
            return bullet.y < this.canvas.height + 20 && bullet.y > -20;
        });
        
        // Update pickups
        this.pickups = this.pickups.filter(pickup => {
            pickup.y += pickup.vy;
            pickup.time++;
            if (this.checkCollision(this.player, pickup)) {
                this.applyPowerup(pickup.type);
                return false;
            }
            return pickup.y < this.canvas.height + 20;
        });
        
        // Update enemies
        this.enemies = this.enemies.filter(enemy => {
            enemy.y += enemy.speed;
            
            // Hunt the player: steer horizontally toward their X so a player
            // camping a corner still gets chased down. Lateral speed is capped
            // near the descent speed so it's beatable, but never ignorable.
            if (enemy.hunt > 0) {
                const dx = this.player.x - enemy.x;
                const maxLat = enemy.speed * 1.35;
                enemy.x += Math.max(-maxLat, Math.min(maxLat, dx * enemy.hunt));
            }
            enemy.x += Math.sin(enemy.y * 0.05) * enemy.wobble;
            
            if (enemy.flash > 0) enemy.flash--;
            
            // Check collision with player
            if (this.checkCollision(enemy, this.player) && !this.isInvincible()) {
                this.takeDamage(Math.round(10 * (this.difficultyMul.enemyDamage || 1)));
                this.createExplosion(enemy.x, enemy.y, '#ff6b6b');
                AudioSystem.playHit();
                return false;
            }
            
            // Check collision with bullets
            for (let i = this.bullets.length - 1; i >= 0; i--) {
                if (this.checkCollision(enemy, this.bullets[i])) {
                    enemy.health--;
                    enemy.flash = 3;
                    this.bullets.splice(i, 1);
                    if (enemy.health <= 0) {
                        this.createExplosion(enemy.x, enemy.y, '#ffaa00');
                        this.onEnemyKilled(enemy);
                        return false;
                    }
                }
            }
            
            return enemy.y < this.canvas.height + 50;
        });
        
        // Update boss
        if (this.bossActive && this.boss) {
            const b = this.boss;
            if (b.flash > 0) b.flash--;
            this._bossTime++;
            
            // ---- BOSS AWARENESS ----
            // The boss hunts the player: it drifts toward a hover point directly
            // above the ship, so it always knows roughly where you are. Existing
            // wall bounces keep it roaming, but the homing pull keeps it on you.
            const hoverY = Math.min(this.canvas.height - 220, Math.max(120, this.player.y - 260));
            const dx = this.player.x - b.x;
            const dy = hoverY - b.y;
            const hunt = 0.02 * this.speedScale;
            b.speedX += dx * hunt;
            b.speedY += dy * hunt;
            
            const maxSp = (3.2 + this.currentLevel * 0.2) * this.speedScale * (this.difficultyMul.bossSpeed || 1);
            if (Math.abs(b.speedX) > maxSp) b.speedX = Math.sign(b.speedX) * maxSp;
            if (Math.abs(b.speedY) > maxSp) b.speedY = Math.sign(b.speedY) * maxSp;
            
            b.x += b.speedX;
            b.y += b.speedY;
            
            // Bounce off walls
            if (b.x <= 50 || b.x >= this.canvas.width - 50) {
                b.speedX *= -1;
            }
            if (b.y <= 100 || b.y >= this.canvas.height - 200) {
                b.speedY *= -1;
            }
            
            // Boss shooting: aimed volleys on a cooldown, calmer on small screens
            if (now >= b.nextShotAt) {
                this.bossShoot();
                const enraged = b.health < b.maxHealth * 0.5;
                const baseInterval = enraged ? 950 : 1300;
                const jitter = 0.75 + Math.random() * 0.5;
                b.nextShotAt = now + (baseInterval * jitter) / this.speedScale / (this.difficultyMul.bossShootRate || 1);
            }
            
            // Check collision with player
            if (this.checkCollision(b, this.player) && !this.isInvincible()) {
                this.takeDamage(Math.round(CONFIG.bossDamage * (this.difficultyMul.bossDamage || 1)));
            }
            
            // Check collision with bullets
            for (let i = this.bullets.length - 1; i >= 0; i--) {
                if (this.checkCollision(b, this.bullets[i])) {
                    const bullet = this.bullets[i];
                    b.health--;
                    b.flash = 2;
                    this.bullets.splice(i, 1);
                    this.createExplosion(bullet.x, bullet.y, '#ff00ff');
                    
                    if (b.health <= 0) {
                        this.bossDefeated();
                        break;
                    }
                }
            }
        }
        
        // Update particles
        this.particles = this.particles.filter(particle => {
            particle.x += particle.vx;
            particle.y += particle.vy;
            particle.life--;
            particle.alpha = particle.life / particle.maxLife;
            return particle.life > 0;
        });
        
        if (this.shakeTime > 0) this.shakeTime--;
        if (this.flashScreen > 0) this.flashScreen--;
        
        if (++this._hudFrame % 4 === 0) this.updateHUD();
    }
    
    handleKeyboardMovement() {
        if (!this.isPlaying || this.menuMode || this.isPaused) return;
        const k = this.keys;
        let dx = 0;
        let dy = 0;
        if (k['arrowleft'] || k['a']) dx -= 1;
        if (k['arrowright'] || k['d']) dx += 1;
        if (k['arrowup'] || k['w']) dy -= 1;
        if (k['arrowdown'] || k['s']) dy += 1;
        if (dx || dy) {
            const speed = 6.5 * this.speedScale;
            this.player.x = Math.max(25, Math.min(this.canvas.width - 25, this.player.x + dx * speed));
            this.player.y = Math.max(this.hudHeight + 16, Math.min(this.canvas.height - 60, this.player.y + dy * speed));
        }
    }
    
    updateStars() {
        this.stars.forEach(star => {
            star.y += star.speed;
            if (star.y > this.canvas.height) {
                star.y = 0;
                star.x = Math.random() * this.canvas.width;
            }
        });
        
        // Shooting star spawn
        if (this.shootingStars.length < 2 && Math.random() < 0.002) {
            this.shootingStars.push({
                x: Math.random() * this.canvas.width,
                y: Math.random() * this.canvas.height * 0.4,
                vx: Math.random() * 4 + 6,
                vy: Math.random() * 3 + 4,
                life: 50
            });
        }
        
        // Update shooting stars
        this.shootingStars = this.shootingStars.filter(star => {
            star.x += star.vx;
            star.y += star.vy;
            star.life--;
            return star.life > 0 && star.y < this.canvas.height;
        });
    }
    
    render() {
        // Screen shake
        this.ctx.save();
        if (this.shakeTime > 0) {
            const mag = this.shakeMag * (this.shakeTime / this.shakeMax);
            this.ctx.translate((Math.random() - 0.5) * 2 * mag, (Math.random() - 0.5) * 2 * mag);
        }
        
        this.drawBackground();
        this.drawStars();
        
        // Draw player (flicker while invincible)
        if (!this.isInvincible() || Math.floor(Date.now() / 80) % 2 === 0) {
            this.drawPlayer();
        }
        
        // Draw bullets
        this.ctx.fillStyle = '#cfe6ff';
        this.bullets.forEach(bullet => {
            this.drawGlow('#4a9eff', bullet.x, bullet.y, 12);
            this.ctx.fillRect(bullet.x - 2, bullet.y - 4, 4, 8);
        });
        
        // Draw enemy bullets
        this.ctx.fillStyle = '#ff8a7a';
        this.enemyBullets.forEach(bullet => {
            this.drawGlow('#ff2a2a', bullet.x, bullet.y, 16);
            this.ctx.fillRect(bullet.x - 3, bullet.y - 3, 6, 6);
        });
        
        // Draw pickups
        this.pickups.forEach(pickup => this.drawPickup(pickup));
        
        // Draw enemies
        this.enemies.forEach(enemy => {
            this.ctx.fillStyle = enemy.flash > 0 ? '#ffffff' : (enemy.color || '#ff6b6b');
            this.drawEnemyShape(enemy);
        });
        
        // Draw boss
        if (this.bossActive && this.boss) {
            this.drawBoss(this.boss);
        }
        
        // Draw particles
        this.particles.forEach(particle => {
            this.ctx.globalAlpha = particle.alpha;
            this.ctx.fillStyle = particle.color;
            this.ctx.beginPath();
            this.ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
            this.ctx.fill();
        });
        this.ctx.globalAlpha = 1;
        
        // Bomb flash
        if (this.flashScreen > 0) {
            this.ctx.globalAlpha = (this.flashScreen / 12) * 0.5;
            this.ctx.fillStyle = '#ffffff';
            this.ctx.fillRect(-20, -20, this.canvas.width + 40, this.canvas.height + 40);
            this.ctx.globalAlpha = 1;
        }
        this.ctx.restore();
    }
    
    drawBackground() {
        const w = this.canvas.width, h = this.canvas.height;
        const img = this.bgImage || null;
        const wantSrc = img && img.complete && img.naturalWidth ? img.src : null;
        const sizeDirty = !this._bgCanvas || this._bgCanvas.width !== w || this._bgCanvas.height !== h;
        if (sizeDirty || this._bgPainted !== wantSrc) {
            this._bgPainted = wantSrc;
            this.buildBackground();
        }
        this.ctx.drawImage(this._bgCanvas, 0, 0);
    }
    
    buildBackground() {
        const w = this.canvas.width, h = this.canvas.height;
        if (!this._bgCanvas) this._bgCanvas = document.createElement('canvas');
        this._bgCanvas.width = w;
        this._bgCanvas.height = h;
        const c = this._bgCanvas.getContext('2d');
        
        // Themed background image (cover-fit) when available
        const img = this.bgImage;
        if (img && img.complete && img.naturalWidth) {
            const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
            const dw = img.naturalWidth * scale;
            const dh = img.naturalHeight * scale;
            c.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
            // Vignette + slight dim so the ship and projectiles stay readable
            const vignette = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.38, w / 2, h / 2, Math.max(w, h) * 0.78);
            vignette.addColorStop(0, 'rgba(3,6,18,0.15)');
            vignette.addColorStop(0.6, 'rgba(3,6,18,0.4)');
            vignette.addColorStop(1, 'rgba(2,4,12,0.78)');
            c.fillStyle = vignette;
            c.fillRect(0, 0, w, h);
            return;
        }
        
        // Fallback: gradient sky
        const gradient = c.createLinearGradient(0, 0, 0, h);
        gradient.addColorStop(0, this.bgTop || '#0a0a1a');
        gradient.addColorStop(1, this.bgBottom || '#1a1a3a');
        c.fillStyle = gradient;
        c.fillRect(0, 0, w, h);
        
        this.drawNebula(c);
        this.drawPlanet(c);
    }
    
    drawNebula(ctx) {
        ctx = ctx || this.ctx;
        const color = this.bgColor || '#4a9eff';
        const nx = this.bg.nebulaX || this.canvas.width * 0.72;
        const ny = this.bg.nebulaY || this.canvas.height * 0.2;
        const r = this.canvas.width * 0.45;
        const glow = ctx.createRadialGradient(nx, ny, 0, nx, ny, r);
        glow.addColorStop(0, this.hexToRgba(color, 0.16));
        glow.addColorStop(0.6, this.hexToRgba(color, 0.06));
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
    
    drawPlanet(ctx) {
        ctx = ctx || this.ctx;
        const color = this.bgColor || '#4a9eff';
        const px = this.bg.planetX || this.canvas.width * 0.18;
        const py = this.bg.planetY || this.canvas.height * 0.18;
        const r = this.bg.planetR || Math.min(this.canvas.width, this.canvas.height) * 0.13;
        
        // Atmosphere glow
        const glow = ctx.createRadialGradient(px, py, r * 0.6, px, py, r * 2);
        glow.addColorStop(0, this.hexToRgba(color, 0.28));
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(px, py, r * 2, 0, Math.PI * 2);
        ctx.fill();
        
        // Body
        const body = ctx.createRadialGradient(px - r * 0.3, py - r * 0.3, r * 0.1, px, py, r);
        body.addColorStop(0, '#ffffff');
        body.addColorStop(0.18, color);
        body.addColorStop(1, '#050b14');
        ctx.fillStyle = body;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
        
        // Craters
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        for (let i = 0; i < 5; i++) {
            const a = i * 2.399;
            const cr = r * (0.32 - i * 0.04);
            const cx = px + Math.cos(a) * r * 0.45;
            const cy = py + Math.sin(a) * r * 0.45;
            ctx.beginPath();
            ctx.arc(cx, cy, cr, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    
    getGlowSprite(color) {
        if (this._glowCache[color]) return this._glowCache[color];
        const size = 96;
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const g = c.getContext('2d');
        const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
        grad.addColorStop(0, this.hexToRgba(color, 0.8));
        grad.addColorStop(0.4, this.hexToRgba(color, 0.3));
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, size, size);
        this._glowCache[color] = c;
        return c;
    }
    
    drawGlow(color, x, y, radius) {
        const sprite = this.getGlowSprite(color);
        const d = radius * 3;
        this.ctx.drawImage(sprite, x - d / 2, y - d / 2, d, d);
    }
    
    drawStars() {
        const cw = this.canvas.width, ch = this.canvas.height;
        const ctx = this.ctx;
        // Tiny stars as cheap rects, grouped by layer to minimize state changes
        for (let layer = 0; layer < 3; layer++) {
            ctx.fillStyle = `rgba(255,255,255,${0.25 + layer * 0.25})`;
            this.stars.forEach(star => {
                if (star.layer !== layer) return;
                const tw = 0.6 + 0.4 * Math.sin(star.twinkle += 0.08);
                ctx.globalAlpha = 0.35 + layer * 0.3 + 0.25 * tw;
                ctx.fillRect(Math.round(star.x), Math.round(star.y), layer === 0 ? 1 : (layer === 1 ? 2 : 3), layer === 0 ? 1 : (layer === 1 ? 2 : 3));
            });
        }
        ctx.globalAlpha = 1;
        
        // Shooting stars
        this.shootingStars.forEach(star => {
            this.ctx.globalAlpha = Math.max(0, star.life / 50);
            this.ctx.strokeStyle = 'rgba(255,255,255,0.85)';
            this.ctx.lineWidth = 2;
            this.ctx.beginPath();
            this.ctx.moveTo(star.x, star.y);
            this.ctx.lineTo(star.x - star.vx * 4, star.y - star.vy * 4);
            this.ctx.stroke();
        });
        this.ctx.lineWidth = 1;
        this.ctx.globalAlpha = 1;
    }
    
    drawPlayer() {
        const p = this.player;
        const shape = this.shipShape || 'arrow';
        const flicker = this.isInvincible() && Math.floor(Date.now() / 90) % 2 === 0;
        this.ctx.globalAlpha = flicker ? 0.4 : 1;
        
        this.drawGlow(p.color, p.x, p.y, 34);
        this.drawShipShape(shape, p.color, p.x, p.y, 1);
        
        // Cockpit (arrow only)
        if (shape === 'arrow') {
            this.ctx.fillStyle = '#6abfff';
            this.ctx.beginPath();
            this.ctx.arc(p.x, p.y - 5, 8, 0, Math.PI * 2);
            this.ctx.fill();
        }
        
        // Engine glow
        const eBase = shape === 'heart' ? 12 : shape === 'star' ? 10 : 20;
        this.ctx.fillStyle = `rgba(255, 150, 50, ${Math.random() * 0.5 + 0.5})`;
        this.ctx.beginPath();
        this.ctx.moveTo(p.x - 10, p.y + eBase - 2);
        this.ctx.lineTo(p.x, p.y + eBase + 12);
        this.ctx.lineTo(p.x + 10, p.y + eBase - 2);
        this.ctx.closePath();
        this.ctx.fill();
        
        this.ctx.globalAlpha = 1;
        
        // Shield bubble
        if (this.shield > 0) {
            const alpha = 0.35 + 0.15 * Math.sin(Date.now() * 0.01);
            this.ctx.strokeStyle = `rgba(61, 214, 255, ${alpha})`;
            this.ctx.lineWidth = 2;
            this.drawGlow('#3dd6ff', p.x, p.y, 40);
            this.ctx.beginPath();
            this.ctx.arc(p.x, p.y, 34, 0, Math.PI * 2);
            this.ctx.stroke();
        }
    }
    
    drawShipShape(shape, color, x, y, scale) {
        const s = scale || 1;
        this.ctx.fillStyle = color;
        this.ctx.beginPath();
        if (shape === 'heart') {
            this.ctx.moveTo(x, y + 12 * s);
            this.ctx.bezierCurveTo(x - 22 * s, y - 4 * s, x - 11 * s, y - 26 * s, x, y - 9 * s);
            this.ctx.bezierCurveTo(x + 11 * s, y - 26 * s, x + 22 * s, y - 4 * s, x, y + 12 * s);
        } else if (shape === 'star') {
            for (let i = 0; i < 10; i++) {
                const a = (Math.PI / 5) * i - Math.PI / 2;
                const rad = (i % 2 === 0 ? 24 : 10) * s;
                const vx = x + Math.cos(a) * rad;
                const vy = y + Math.sin(a) * rad;
                if (i === 0) this.ctx.moveTo(vx, vy); else this.ctx.lineTo(vx, vy);
            }
        } else {
            this.ctx.moveTo(x, y - 25 * s);
            this.ctx.lineTo(x - 20 * s, y + 20 * s);
            this.ctx.lineTo(x, y + 10 * s);
            this.ctx.lineTo(x + 20 * s, y + 20 * s);
        }
        this.ctx.closePath();
        this.ctx.fill();
    }
    
    drawShipPreview(ctx, skin, width, height) {
        const saved = this.ctx;
        this.ctx = ctx;
        ctx.save();
        ctx.clearRect(0, 0, width, height);
        ctx.translate(width / 2, height / 2 + 2);
        this.ctx.shadowColor = skin.color;
        this.ctx.shadowBlur = 12;
        this.drawShipShape(skin.shape, skin.color, 0, 0, 0.9);
        this.ctx.restore();
        this.ctx = saved;
    }
    
    drawEnemyShape(enemy) {
        const x = enemy.x, y = enemy.y;
        this.ctx.beginPath();
        switch (enemy.type) {
            case 'pattern': // Diamond
                this.ctx.moveTo(x, y - 16);
                this.ctx.lineTo(x + 16, y);
                this.ctx.lineTo(x, y + 16);
                this.ctx.lineTo(x - 16, y);
                this.ctx.closePath();
                break;
            case 'smart': // Triangle pointing down
                this.ctx.moveTo(x, y + 16);
                this.ctx.lineTo(x - 16, y - 12);
                this.ctx.lineTo(x + 16, y - 12);
                this.ctx.closePath();
                break;
            case 'variable': // Hexagon
                for (let i = 0; i < 6; i++) {
                    const a = (Math.PI / 3) * i - Math.PI / 2;
                    const vx = x + Math.cos(a) * 16;
                    const vy = y + Math.sin(a) * 16;
                    if (i === 0) this.ctx.moveTo(vx, vy); else this.ctx.lineTo(vx, vy);
                }
                this.ctx.closePath();
                break;
            case 'function': // Square
                this.ctx.rect(x - 12, y - 12, 24, 24);
                break;
            case 'bug': // X shape
                this.ctx.moveTo(x - 14, y - 14);
                this.ctx.lineTo(x + 14, y + 14);
                this.ctx.moveTo(x + 14, y - 14);
                this.ctx.lineTo(x - 14, y + 14);
                this.ctx.strokeStyle = this.ctx.fillStyle;
                this.ctx.lineWidth = 4;
                this.ctx.stroke();
                this.ctx.lineWidth = 1;
                return;
            case 'elite': // Spiky star
                for (let i = 0; i < 10; i++) {
                    const a = (Math.PI / 5) * i - Math.PI / 2;
                    const rad = i % 2 === 0 ? 20 : 10;
                    const vx = x + Math.cos(a) * rad;
                    const vy = y + Math.sin(a) * rad;
                    if (i === 0) this.ctx.moveTo(vx, vy); else this.ctx.lineTo(vx, vy);
                }
                this.ctx.closePath();
                break;
            default: // Circle
                this.ctx.arc(x, y, 15, 0, Math.PI * 2);
        }
        this.ctx.fill();
    }
    
    drawPickup(pickup) {
        const pulse = 1 + 0.15 * Math.sin(pickup.time * 0.2);
        const r = 12 * pulse;
        let color = '#ffd700';
        if (pickup.type === 'health') color = '#ff4d8d';
        else if (pickup.type === 'rapid') color = '#ffd700';
        else if (pickup.type === 'shield') color = '#3dd6ff';
        
        // Glow aura
        this.drawGlow(color, pickup.x, pickup.y, r + 6);
        
        this.ctx.fillStyle = color;
        this.ctx.beginPath();
        
        if (pickup.type === 'health') {
            this.ctx.moveTo(pickup.x, pickup.y + r * 0.6);
            this.ctx.bezierCurveTo(pickup.x - r * 1.1, pickup.y + r * 0.05, pickup.x - r * 0.5, pickup.y - r * 0.8, pickup.x, pickup.y - r * 0.15);
            this.ctx.bezierCurveTo(pickup.x + r * 0.5, pickup.y - r * 0.8, pickup.x + r * 1.1, pickup.y + r * 0.05, pickup.x, pickup.y + r * 0.6);
        } else if (pickup.type === 'shield') {
            this.ctx.moveTo(pickup.x, pickup.y - r);
            this.ctx.lineTo(pickup.x + r * 0.9, pickup.y - r * 0.45);
            this.ctx.lineTo(pickup.x + r * 0.7, pickup.y + r * 0.75);
            this.ctx.lineTo(pickup.x, pickup.y + r);
            this.ctx.lineTo(pickup.x - r * 0.7, pickup.y + r * 0.75);
            this.ctx.lineTo(pickup.x - r * 0.9, pickup.y - r * 0.45);
        } else {
            this.ctx.moveTo(pickup.x + r * 0.25, pickup.y - r);
            this.ctx.lineTo(pickup.x - r * 0.5, pickup.y + r * 0.1);
            this.ctx.lineTo(pickup.x - r * 0.1, pickup.y + r * 0.1);
            this.ctx.lineTo(pickup.x - r * 0.25, pickup.y + r);
            this.ctx.lineTo(pickup.x + r * 0.5, pickup.y - r * 0.1);
            this.ctx.lineTo(pickup.x + r * 0.1, pickup.y - r * 0.1);
        }
        this.ctx.closePath();
        this.ctx.fill();
    }
    
    shoot() {
        const rapid = Date.now() < this.rapidUntil;
        const offsets = rapid ? [-12, 0, 12] : [0];
        for (const offset of offsets) {
            this.bullets.push({
                x: this.player.x + offset,
                y: this.player.y - 30
            });
        }
        
        // Muzzle flash
        for (let i = 0; i < 3; i++) {
            this.particles.push({
                x: this.player.x + (Math.random() - 0.5) * 6,
                y: this.player.y - 25,
                vx: (Math.random() - 0.5) * 2,
                vy: -Math.random() * 2 - 1,
                life: 8,
                maxLife: 8,
                color: '#7fd4ff',
                size: Math.random() * 2 + 1,
                alpha: 1
            });
        }
        AudioSystem.playLaser();
    }
    
    spawnEnemy() {
        const level = LEVELS[this.currentLevel];
        const type = level.enemyType || 'basic';
        const m = this.difficultyMul;
        
        // How aggressively this enemy type chases the player's position.
        // This is the horizontal steering rate (proportion of distance per
        // frame toward the player). High = corners don't save you.
        const huntMap = { smart: 0.06, elite: 0.05, mothership: 0.05, basic: 0.04, variable: 0.045, function: 0.045, pattern: 0.03, bug: 0.035 };
        const hunt = (huntMap[type] ?? 0.04) * (1 + this.currentLevel * 0.05);
        
        this.enemies.push({
            x: Math.random() * (this.canvas.width - 60) + 30,
            y: this.hudHeight - 60,
            speed: (CONFIG.enemyBaseSpeed + (this.currentLevel * 0.5)) * this.speedScale * (m.enemySpeed || 1),
            health: Math.ceil((CONFIG.enemyBaseHealth + Math.floor(this.currentLevel / 2)) * (m.enemyHealth || 1)),
            wobble: type === 'pattern' ? 3 : 1,
            color: level.color || '#ff6b6b',
            type: type,
            hunt: hunt,
            flash: 0
        });
    }
    
    onEnemyKilled(enemy) {
        this.combo++;
        this.comboTimer = Date.now() + 2000;
        const multiplier = Math.min(5, 1 + Math.floor(this.combo / 5));
        this.score += CONFIG.scorePerEnemy * multiplier;
        AudioSystem.playExplosion();
        
        if (typeof Game !== 'undefined') {
            Game.bumpStat('enemiesKilled', 1);
            Game.bumpStat('maxCombo', 0);
        }
        
        // Chance to drop a power-up (rarer on higher tech = more tension, and tuned by difficulty)
        if (Math.random() < 0.04 * (this.difficultyMul.powerupChance || 1)) {
            const roll = Math.random();
            const type = roll < 0.38 ? 'health' : roll < 0.72 ? 'rapid' : 'shield';
            this.pickups.push({
                x: enemy.x,
                y: enemy.y,
                type: type,
                vy: 2,
                time: 0
            });
        }
    }
    
    applyPowerup(type) {
        if (typeof Game !== 'undefined') Game.bumpStat('powerupsCollected', 1);
        
        if (type === 'health') {
            this.health = Math.min(CONFIG.maxHealth, this.health + 15);
            this.particles.push(
                { x: this.player.x, y: this.player.y, vx: 0, vy: -2, life: 20, maxLife: 20, color: '#ff4d8d', size: 4, alpha: 1 },
                { x: this.player.x - 15, y: this.player.y, vx: -1, vy: -1, life: 20, maxLife: 20, color: '#ff4d8d', size: 3, alpha: 1 },
                { x: this.player.x + 15, y: this.player.y, vx: 1, vy: -1, life: 20, maxLife: 20, color: '#ff4d8d', size: 3, alpha: 1 }
            );
        } else if (type === 'rapid') {
            this.rapidUntil = Date.now() + 5000;
            this.particles.push(
                { x: this.player.x, y: this.player.y, vx: 0, vy: -2, life: 20, maxLife: 20, color: '#ffd700', size: 4, alpha: 1 },
                { x: this.player.x, y: this.player.y - 15, vx: 0, vy: -2, life: 20, maxLife: 20, color: '#ffd700', size: 3, alpha: 1 }
            );
        } else if (type === 'shield') {
            this.shield = 1;
            this.particles.push(
                { x: this.player.x, y: this.player.y - 30, vx: 0, vy: -2, life: 25, maxLife: 25, color: '#3dd6ff', size: 4, alpha: 1 },
                { x: this.player.x - 25, y: this.player.y - 10, vx: -1, vy: -1, life: 25, maxLife: 25, color: '#3dd6ff', size: 3, alpha: 1 },
                { x: this.player.x + 25, y: this.player.y - 10, vx: 1, vy: -1, life: 25, maxLife: 25, color: '#3dd6ff', size: 3, alpha: 1 }
            );
        }
        AudioSystem.playPowerUp();
        this.updateHUD();
    }
    
    spawnBoss() {
        if (this.bossSpawned) return;
        this.bossSpawned = true;
        
        const m = this.difficultyMul;
        const level = LEVELS[this.currentLevel] || {};
        const health = Math.round(CONFIG.bossHealth * (1 + this.currentLevel * 0.45) * (m.bossHealth || 1));
        const speedBoost = (1 + this.currentLevel * 0.08) * (m.bossSpeed || 1);
        const shape = level.bossShape || 'byte';
        const color = level.bossColor || '#ff00ff';
        const radius = this.bossRadius(shape);
        this.boss = {
            x: this.canvas.width / 2,
            y: 150,
            speedX: 3.3 * this.speedScale * speedBoost,
            speedY: 2.2 * this.speedScale * speedBoost,
            health: health,
            maxHealth: health,
            width: radius * 2,
            name: level.bossName || 'Alien Command',
            shape: shape,
            color: color,
            attack: level.bossAttack || 'spread',
            flash: 0,
            shotAngle: 0,
            shotTick: 0,
            nextShotAt: Date.now() + Math.round(1400 / (m.bossShootRate || 1))
        };
        this.bossActive = true;
        
        this.addShake(4, 10);
        const bossWarning = document.getElementById('boss-warning');
        if (bossWarning) bossWarning.classList.remove('hidden');
        AudioSystem.playBossWarning();
        
        setTimeout(() => {
            const warning = document.getElementById('boss-warning');
            if (warning) warning.classList.add('hidden');
        }, 3000);
    }
    
    bossRadius(shape) {
        const radii = {
            byte: 38,
            phantom: 42,
            arachnid: 44,
            crystal: 36,
            ringlord: 44,
            corrupter: 40,
            golem: 44,
            overlord: 46
        };
        return radii[shape] || 40;
    }
    
    bossShoot() {
        const b = this.boss;
        const s = this.speedScale;
        const attack = b.attack || 'spread';
        
        // projectile helper: velocity split from the true aim angle.
        // bullet.vx is horizontal velocity (positive = right),
        // bullet.speed is vertical velocity (positive = down, since the
        // update loop does bullet.y += bullet.speed).
        const bSpeed = this.difficultyMul.enemyBulletSpeed || 1;
        const fire = (angle, speed) => {
            this.enemyBullets.push({
                x: b.x,
                y: b.y + 30,
                vx: Math.cos(angle) * speed * bSpeed,
                speed: Math.sin(angle) * speed * bSpeed,
                isEnemy: true
            });
        };
        // Exact aim at the player's center, from the projectile origin.
        const aimAngle = () => {
            const dx = this.player.x - b.x;
            const dy = this.player.y - (b.y + 30);
            return Math.atan2(dy, dx);
        };
        
        if (attack === 'spread') {
            // Fan centered exactly on the player
            const count = Math.max(3, Math.round(5 * s));
            const fan = 1.5 * s;
            const base = aimAngle();
            for (let i = -(count - 1) / 2; i <= (count - 1) / 2; i++) {
                const a = base + (i / (count - 1)) * fan;
                fire(a, 5 * s);
            }
        } else if (attack === 'ring') {
            // Full ring + a direct aimed shot so it always threatens the player
            const amount = Math.max(10, Math.round(14 * s));
            for (let i = 0; i < amount; i++) {
                const a = (i / amount) * Math.PI * 2;
                fire(a, 4.6 * s);
            }
            fire(aimAngle(), 6.2 * s);
        } else if (attack === 'spiral') {
            // Rotating spiral, axis locked onto the player
            const a = aimAngle() + b.shotAngle;
            fire(a, 5.4 * s);
            fire(a + Math.PI, 5.4 * s);
            b.shotAngle += 0.38;
        } else if (attack === 'snake') {
            const a = aimAngle();
            for (let i = -1; i <= 1; i++) {
                fire(a + i * 0.09, 4.8 * s);
            }
        } else if (attack === 'aim') {
            // Triple aimed burst straight at the player
            const a = aimAngle();
            fire(a, 6.8 * s);
            fire(a - 0.22, 5.2 * s);
            fire(a + 0.22, 5.2 * s);
        } else if (attack === 'rain') {
            // Aimed rain: widescreen of shots centered on the player
            const center = aimAngle();
            const count = Math.max(5, Math.round(7 * s));
            for (let i = 0; i < count; i++) {
                const spread = (Math.random() - 0.5) * 0.75;
                fire(center + spread, (4.2 + Math.random() * 1.8) * s);
            }
        } else {
            fire(aimAngle(), 5 * s);
        }
        b.shotTick++;
    }
    
    drawBoss(boss) {
        const t = this._bossTime / 60;
        const c = boss.flash > 0 ? '#ffffff' : boss.color;
        const ctx = this.ctx;
        const PI2 = Math.PI * 2;
        
        // Pulse glow under every boss
        this.drawGlow(boss.color, boss.x, boss.y, 62 + Math.sin(t * 3) * 5);
        
        ctx.save();
        ctx.translate(boss.x, boss.y);
        switch (boss.shape) {
            case 'byte': // armored chip with pulsing core - Earth
                ctx.rotate(t * 0.3);
                ctx.fillStyle = c;
                ctx.fillRect(-26, -26, 52, 52);
                ctx.globalAlpha = 0.8;
                ctx.strokeStyle = c;
                ctx.lineWidth = 3;
                ctx.strokeRect(-34, -34, 68, 68);
                ctx.globalAlpha = 1;
                ctx.fillStyle = 'rgba(10,10,26,0.85)';
                ctx.beginPath();
                ctx.moveTo(-26, 8); ctx.lineTo(2, -12); ctx.lineTo(24, 16); ctx.lineTo(6, 26);
                ctx.closePath(); ctx.fill();
                break;
            case 'phantom': // wispy crescent with glaring eye - TrES-2b
                ctx.globalAlpha = 0.85;
                ctx.fillStyle = c;
                ctx.beginPath();
                ctx.arc(0, -4, 34, Math.PI * 0.15, Math.PI * 1.85);
                ctx.lineTo(10, 8);
                ctx.closePath(); ctx.fill();
                ctx.globalAlpha = 1;
                ctx.beginPath(); ctx.arc(12, 2, 9, 0, PI2);
                ctx.fillStyle = '#fff'; ctx.fill();
                ctx.beginPath(); ctx.arc(10, 2, 4, 0, PI2);
                ctx.fillStyle = '#ff0020'; ctx.fill();
                break;
            case 'arachnid': // spider body with segmented legs - Mars
                ctx.fillStyle = c;
                ctx.beginPath(); ctx.arc(0, 0, 26, 0, PI2); ctx.fill();
                for (let i = 0; i < 6; i++) {
                    const a = -Math.PI / 2 + (i - 2.5) * 0.62 + Math.sin(t * 2 + i) * 0.06;
                    ctx.strokeStyle = c;
                    ctx.lineWidth = 4;
                    ctx.beginPath();
                    ctx.moveTo(Math.cos(a) * 24, Math.sin(a) * 24 + 4);
                    ctx.lineTo(Math.cos(a) * 40, Math.sin(a) * 40);
                    ctx.lineTo(Math.cos(a + 0.5) * 52, Math.sin(a + 0.5) * 52 + 2);
                    ctx.stroke();
                }
                ctx.fillStyle = 'rgba(10,10,25,0.6)';
                ctx.beginPath(); ctx.arc(0, 4, 12, 0, PI2); ctx.fill();
                ctx.fillStyle = '#fff';
                ctx.beginPath(); ctx.arc(-8, -18, 4, 0, PI2); ctx.arc(8, -18, 4, 0, PI2); ctx.fill();
                ctx.fillStyle = '#e03030';
                ctx.beginPath(); ctx.arc(-8, -18, 2, 0, PI2); ctx.arc(8, -18, 2, 0, PI2); ctx.fill();
                break;
            case 'crystal': // rotating diamond with facets - Uranus
                ctx.rotate(t * 0.9);
                ctx.fillStyle = c;
                ctx.beginPath();
                ctx.moveTo(0, -36); ctx.lineTo(22, -8); ctx.lineTo(14, 24); ctx.lineTo(0, 36);
                ctx.lineTo(-14, 24); ctx.lineTo(-22, -8);
                ctx.closePath(); ctx.fill();
                ctx.strokeStyle = 'rgba(255,255,255,0.5)';
                ctx.lineWidth = 2;
                ctx.beginPath(); ctx.moveTo(0, -36); ctx.lineTo(0, 36); ctx.stroke();
                ctx.beginPath(); ctx.moveTo(-22, -8); ctx.lineTo(22, -8); ctx.stroke();
                ctx.fillStyle = '#ffffff';
                ctx.beginPath(); ctx.arc(0, 0, 7 + 3 * Math.sin(t * 3), 0, PI2); ctx.fill();
                break;
            case 'ringlord': // core with orbiting band - Saturn
                ctx.fillStyle = c;
                ctx.beginPath(); ctx.arc(0, 0, 24, 0, PI2); ctx.fill();
                ctx.rotate(0.35 + Math.sin(t * 0.8) * 0.15);
                ctx.strokeStyle = c;
                ctx.lineWidth = 7;
                ctx.beginPath(); ctx.ellipse(0, 0, 42, 13, 0, 0, PI2); ctx.stroke();
                ctx.strokeStyle = 'rgba(255,255,255,0.35)';
                ctx.lineWidth = 2;
                ctx.beginPath(); ctx.ellipse(0, 0, 35, 9, 0, 0, PI2); ctx.stroke();
                break;
            case 'corrupter': // insect with wings, mandibles, stinger - Alpha Centauri
                ctx.fillStyle = c;
                for (let i = 0; i < 8; i++) {
                    const a = (i / 8) * PI2 + t * 0.2;
                    ctx.fillRect(Math.cos(a) * 26 - 3, Math.sin(a) * 26 - 3, 6, 9);
                }
                ctx.beginPath(); ctx.arc(0, 0, 20, 0, PI2); ctx.fill();
                ctx.beginPath(); ctx.moveTo(0, 20); ctx.lineTo(-6, 36); ctx.lineTo(6, 36); ctx.closePath(); ctx.fill();
                ctx.strokeStyle = 'rgba(255,255,255,0.4)';
                ctx.lineWidth = 3;
                ctx.beginPath(); ctx.ellipse(-27, -7, 15, 8, -0.6, 0, PI2); ctx.stroke();
                ctx.beginPath(); ctx.ellipse(27, -7, 15, 8, 0.6, 0, PI2); ctx.stroke();
                ctx.strokeStyle = c;
                ctx.lineWidth = 3;
                ctx.beginPath(); ctx.moveTo(-10, -18); ctx.lineTo(-17, -29); ctx.stroke();
                ctx.beginPath(); ctx.moveTo(10, -18); ctx.lineTo(17, -29); ctx.stroke();
                ctx.fillStyle = '#d02020';
                ctx.beginPath(); ctx.arc(0, -8, 5, 0, PI2); ctx.fill();
                break;
            case 'golem': // riveted hexagon plating - Kepler-16b
                ctx.rotate(t * 0.2);
                ctx.fillStyle = c;
                for (let i = 0; i < 7; i++) {
                    const a = (i / 7) * PI2 + Math.PI / 7;
                    ctx.beginPath();
                    ctx.arc(Math.cos(a) * 26, Math.sin(a) * 26, 12, 0, PI2);
                    ctx.fill();
                }
                ctx.beginPath(); ctx.arc(0, 0, 14, 0, PI2); ctx.fill();
                ctx.fillStyle = 'rgba(20,10,0,0.75)';
                ctx.beginPath(); ctx.arc(0, 0, 6, 0, PI2); ctx.fill();
                ctx.fillStyle = 'rgba(255,255,255,0.8)';
                for (let i = 0; i < 7; i++) {
                    const a = (i / 7) * PI2 + Math.PI / 7;
                    ctx.beginPath(); ctx.arc(Math.cos(a) * 26, Math.sin(a) * 26, 2.5, 0, PI2); ctx.fill();
                }
                break;
            case 'overlord': // crowned eye with mandibles - Draugr
                ctx.fillStyle = c;
                ctx.beginPath(); ctx.moveTo(-27, 2); ctx.lineTo(-14, 24); ctx.lineTo(-31, 28); ctx.closePath(); ctx.fill();
                ctx.beginPath(); ctx.moveTo(27, 2); ctx.lineTo(14, 24); ctx.lineTo(31, 28); ctx.closePath(); ctx.fill();
                ctx.beginPath(); ctx.arc(0, 0, 30, Math.PI, 0); ctx.closePath(); ctx.fill();
                for (let i = -2; i <= 2; i++) {
                    ctx.beginPath();
                    ctx.moveTo(i * 12 - 4, -22); ctx.lineTo(i * 12, -37); ctx.lineTo(i * 12 + 4, -22);
                    ctx.closePath(); ctx.fill();
                }
                ctx.beginPath(); ctx.arc(0, 4, 17, 0, PI2);
                ctx.fillStyle = '#fff'; ctx.fill();
                ctx.beginPath(); ctx.arc(Math.sin(t * 2) * 5, 5, 9, 0, PI2);
                ctx.fillStyle = '#a33bff'; ctx.fill();
                ctx.beginPath(); ctx.arc(Math.sin(t * 2) * 5 + 2, 3, 4, 0, PI2);
                ctx.fillStyle = '#000'; ctx.fill();
                break;
            default:
                ctx.fillStyle = c;
                ctx.beginPath(); ctx.arc(0, 0, 34, 0, PI2); ctx.fill();
        }
        ctx.restore();
        
        // Health bar above boss
        const pct = Math.max(0, boss.health / boss.maxHealth);
        this.ctx.fillStyle = 'rgba(255, 0, 0, 0.5)';
        this.ctx.fillRect(boss.x - 45, boss.y - 55, 90, 8);
        this.ctx.fillStyle = '#00ff9d';
        this.ctx.fillRect(boss.x - 45, boss.y - 55, 90 * pct, 8);
    }
    
    checkCollision(obj1, obj2) {
        const dx = obj1.x - obj2.x;
        const dy = obj1.y - obj2.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        const r1 = obj1.width ? obj1.width / 2 : 15;
        const r2 = obj2.width ? obj2.width / 2 : 15;
        return distance < r1 + r2;
    }
    
    createExplosion(x, y, color) {
        for (let i = 0; i < 15; i++) {
            this.particles.push({
                x: x,
                y: y,
                vx: (Math.random() - 0.5) * 10,
                vy: (Math.random() - 0.5) * 10,
                life: 30,
                maxLife: 30,
                color: color,
                size: Math.random() * 4 + 2,
                alpha: 1
            });
        }
    }
    
    isInvincible() {
        return Date.now() < this.invincibleUntil;
    }
    
    addShake(magnitude, maxShake) {
        this.shakeMag = magnitude;
        this.shakeMax = maxShake;
        this.shakeTime = maxShake;
    }
    
    takeDamage(amount) {
        if (this.isInvincible()) return;
        
        // Shield absorbs one hit
        if (this.shield > 0) {
            this.shield = 0;
            this.invincibleUntil = Date.now() + Math.round(900 / this.speedScale);
            this.addShake(3, 8);
            this.createExplosion(this.player.x, this.player.y, '#3dd6ff');
            AudioSystem.playHit();
            this.updateHUD();
            return;
        }
        
        const scaled = Math.max(1, Math.round(amount * this.speedScale));
        this.health -= scaled;
        if (this.health <= 0) {
            this.health = 0;
        }
        this.invincibleUntil = Date.now() + Math.round(1100 / this.speedScale);
        this.addShake(6, 12);
        this.updateHUD();
        
        if (this.health <= 0) {
            this.gameOver();
        }
    }
    
    useBomb() {
        if (!this.isPlaying || this.menuMode || this.isPaused) return;
        if (this.bombs <= 0) return;
        
        this.bombs--;
        this.enemyBullets = [];
        
        const survivors = [];
        this.enemies.forEach(enemy => {
            enemy.health--;
            enemy.flash = 3;
            if (enemy.health <= 0) {
                this.createExplosion(enemy.x, enemy.y, enemy.color || '#ff6b6b');
                AudioSystem.playExplosion();
                this.onEnemyKilled(enemy);
            } else {
                survivors.push(enemy);
            }
        });
        this.enemies = survivors;
        
        if (this.boss && this.bossActive) {
            this.boss.health--;
            this.boss.flash = 3;
            if (this.boss.health <= 0) {
                this.bossDefeated();
            }
        }
        
        this.flashScreen = 12;
        this.addShake(8, 16);
        AudioSystem.playExplosion();
        this.updateHUD();
        
        if (typeof Game !== 'undefined') Game.bumpStat('bombsUsed', 1);
    }
    
    showCallout(text) {
        const el = document.getElementById('callout-display');
        if (!el) return;
        el.textContent = text;
        el.classList.remove('shown');
        void el.offsetWidth;
        el.classList.add('shown');
        clearTimeout(this._calloutTimer);
        this._calloutTimer = setTimeout(() => {
            el.classList.remove('shown');
        }, 1600);
    }
    
    updateHUD() {
        const healthFill = document.getElementById('player-health');
        if (healthFill) healthFill.style.width = `${Math.max(0, this.health)}%`;
        const healthText = document.getElementById('health-text');
        if (healthText) healthText.textContent = `HP: ${Math.max(0, this.health)}%`;
        const scoreEl = document.getElementById('score-display');
        if (scoreEl) scoreEl.textContent = `SCORE: ${this.score}`;
        const comboEl = document.getElementById('combo-display');
        if (comboEl) {
            if (this.combo >= 2) {
                comboEl.textContent = `COMBO x${Math.min(5, 1 + Math.floor(this.combo / 5))}`;
            } else {
                comboEl.textContent = '';
            }
        }
        const bombLabel = document.getElementById('bomb-count');
        if (bombLabel) {
            bombLabel.textContent = this.bombs;
            const bombBtn = document.getElementById('bomb-btn');
            if (bombBtn) {
                if (this.bombs > 0 && this.isPlaying && !this.menuMode) {
                    bombBtn.classList.remove('unavailable');
                } else {
                    bombBtn.classList.add('unavailable');
                }
            }
        }
        const shield = document.getElementById('shield-indicator');
        if (shield) {
            shield.textContent = this.shield > 0 ? '🛡' : '';
        }
        if (this.currentLevel >= 0 && this.currentLevel < LEVELS.length) {
            const planetEl = document.getElementById('planet-display');
            if (planetEl) planetEl.textContent = `TARGET: ${LEVELS[this.currentLevel].name.toUpperCase()}`;
        }
        const waveFill = document.getElementById('wave-fill');
        if (waveFill) {
            const wbb = this.wavesBeforeBoss || CONFIG.wavesBeforeBoss;
            const levelProgress = ((this.wave - 1) + (this.waveEnemiesSpawned / this.totalEnemies)) / wbb * 100;
            waveFill.style.width = `${Math.max(0, Math.min(100, levelProgress))}%`;
        }
        const waveLabel = document.querySelector('.wave-label');
        if (waveLabel) {
            const wbb = this.wavesBeforeBoss || CONFIG.wavesBeforeBoss;
            const currentWave = Math.max(1, Math.min(this.wave, wbb));
            waveLabel.textContent = `WAVE ${currentWave}/${wbb}`;
        }
    }
    
    hexToRgba(hex, alpha) {
        const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '#4a9eff');
        if (!m) return `rgba(74,158,255,${alpha})`;
        const r = parseInt(m[1], 16);
        const g = parseInt(m[2], 16);
        const b = parseInt(m[3], 16);
        return `rgba(${r},${g},${b},${alpha})`;
    }
    
    pause() {
        this.isPaused = true;
    }
    
    resume() {
        this.isPaused = false;
    }
    
    stop() {
        this.isPlaying = false;
        this.isPaused = false;
        this.bullets = [];
        this.enemyBullets = [];
        this.enemies = [];
        this.particles = [];
        this.pickups = [];
        this.boss = null;
        this.bossActive = false;
        const bossWarning = document.getElementById('boss-warning');
        if (bossWarning) bossWarning.classList.add('hidden');
    }
    
    bossDefeated() {
        this.bossActive = false;
        this.levelCleared = true;
        this.createExplosion(this.boss.x, this.boss.y, '#ff00ff');
        this.createExplosion(this.boss.x, this.boss.y, '#ffffff');
        this.score += CONFIG.scorePerBoss;
        this.addShake(10, 20);
        AudioSystem.playExplosion();
        AudioSystem.playVictory();
        
        // Show puzzle
        setTimeout(() => {
            Game.showPuzzleScreen();
        }, 1000);
    }
    
    gameOver() {
        this.isPlaying = false;
        this.loopRunning = false;
        AudioSystem.playDefeat();
        Game.handleLevelLoss();
    }
}