import pygame


class Game:
    def __init__(self):
        pygame.init()

        pygame.display.set_caption("Space Shooter")
        self.screen = pygame.display.set_mode((1920, 1080))
        self.clock = pygame.time.Clock()

        #png
        self.img_ship = pygame.image.load("/home/naveen/python/projectX/data/player.png")

        self.img_boss = pygame.image.load("/home/naveen/python/projectX/data/ship_boss.png")

        self.bg_img = pygame.image.load("/home/naveen/python/projectX/data/bg.jpg")

        self.bg_img = pygame.transform.scale(self.bg_img,(1920,1080))

        # player position
        self.img_pos = [800, 800]
        self.img_boss_pos = [800,100]

        # movement flags
        self.movement = [False, False, False, False]  # W, S, A, D

        self.collision_area = pygame.Rect(50,50,100,100)
         

    def run(self):
        while True:
            for event in pygame.event.get():
                if event.type == pygame.QUIT:
                    pygame.quit()
                    exit()

                if event.type == pygame.KEYDOWN:
                    if event.key == pygame.K_w:
                        self.movement[0] = True
                    if event.key == pygame.K_s:
                        self.movement[1] = True
                    if event.key == pygame.K_a:
                        self.movement[2] = True
                    if event.key == pygame.K_d:
                        self.movement[3] = True

                if event.type == pygame.KEYUP:
                    if event.key == pygame.K_w:
                        self.movement[0] = False
                    if event.key == pygame.K_s:
                        self.movement[1] = False
                    if event.key == pygame.K_a:
                        self.movement[2] = False
                    if event.key == pygame.K_d:
                        self.movement[3] = False

            self.screen.blit(self.bg_img,(0,0))

            # update movement
            self.img_pos[1] += (self.movement[1] - self.movement[0]) * 5
            self.img_pos[0] += (self.movement[3] - self.movement[2]) * 5
            
            
            # draw everything)
            self.screen.blit(self.img_ship, self.img_pos)
            self.screen.blit(self.img_boss, self.img_boss_pos)

            

            pygame.display.update()
            self.clock.tick(60) 


# run game
game = Game()
game.run()
