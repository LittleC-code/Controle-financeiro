import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateCategoryDto, UpdateCategoryDto } from './dto/category.dto';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string) {
    return this.prisma.category.findMany({
      where: { userId, deletedAt: null },
      include: { children: { where: { deletedAt: null } } },
      orderBy: [{ type: 'asc' }, { name: 'asc' }],
    });
  }

  async create(userId: string, dto: CreateCategoryDto) {
    if (dto.parentCategoryId) {
      const parent = await this.prisma.category.findFirst({
        where: { id: dto.parentCategoryId, userId, type: dto.type, deletedAt: null },
      });
      if (!parent) throw new BadRequestException('Categoria pai inválida.');
    }
    return this.prisma.category.create({ data: { ...dto, userId, name: dto.name.trim() } });
  }

  async update(userId: string, id: string, dto: UpdateCategoryDto) {
    await this.assertOwned(userId, id);
    return this.prisma.category.update({ where: { id }, data: { ...dto, name: dto.name?.trim() } });
  }

  async remove(userId: string, id: string) {
    const category = await this.assertOwned(userId, id);
    if (category.isDefault)
      throw new BadRequestException('Categorias padrão não podem ser excluídas.');
    await this.prisma.category.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });
    return { message: 'Categoria movida para a lixeira.' };
  }

  private async assertOwned(userId: string, id: string) {
    const category = await this.prisma.category.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!category) throw new NotFoundException('Categoria não encontrada.');
    return category;
  }
}
