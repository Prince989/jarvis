import {
  BadRequestException,
  Controller,
  Get,
  NotFoundException,
  Param,
} from '@nestjs/common';
import { isIcmDocumentType, type FounderProfileBundle, type IcmDepartmentInfo, type IcmDocumentType } from '@jarvis/shared';
import { IcmNotFoundError, IcmPathError } from './icm.errors.js';
import { IcmService } from './icm.service.js';

@Controller('icm')
export class IcmController {
  constructor(private readonly icm: IcmService) {}

  @Get('departments')
  listDepartments(): Promise<IcmDepartmentInfo[]> {
    return this.settle(this.icm.listDepartments());
  }

  @Get('departments/:department/doc/:docType')
  readDocument(
    @Param('department') department: string,
    @Param('docType') docType: string,
  ): Promise<{ docType: IcmDocumentType; body: string }> {
    if (!isIcmDocumentType(docType)) {
      throw new BadRequestException('Unknown document type.');
    }
    return this.settle(this.readBody(department, docType));
  }

  @Get('founder-profile')
  readFounderProfile(): Promise<FounderProfileBundle> {
    return this.settle(this.icm.readFounderProfile());
  }

  private async readBody(
    department: string,
    docType: IcmDocumentType,
  ): Promise<{ docType: IcmDocumentType; body: string }> {
    const body = await this.icm.readDocument(department, docType);
    return { docType, body };
  }

  private async settle<T>(work: Promise<T>): Promise<T> {
    try {
      return await work;
    } catch (error: unknown) {
      if (error instanceof IcmPathError) {
        throw new BadRequestException(error.message);
      }
      if (error instanceof IcmNotFoundError) {
        throw new NotFoundException(error.message);
      }
      throw error;
    }
  }
}
